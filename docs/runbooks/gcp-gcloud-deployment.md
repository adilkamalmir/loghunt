# GCP GKE Autopilot Deployment Guide (`gcloud` + `kubectl`)

This guide walks through deploying LogHunt v2 end-to-end on Google Cloud Platform (GCP) in **`northamerica-northeast1` (Montreal)** using GKE Autopilot, Cloud SQL PostgreSQL 16 (Private IP), Artifact Registry, and GCP Secret Manager.

---

## 1. Authenticate & Enable Required GCP APIs

```bash
export PROJECT_ID="your-gcp-project-id"
export REGION="northamerica-northeast1"

gcloud auth login
gcloud config set project "$PROJECT_ID"
gcloud config set compute/region "$REGION"

gcloud services enable \
  container.googleapis.com \
  artifactregistry.googleapis.com \
  sqladmin.googleapis.com \
  secretmanager.googleapis.com \
  servicenetworking.googleapis.com
```

---

## 2. Create Artifact Registry & Push Container Images

Build with `--platform linux/amd64` if building on Apple Silicon (`arm64`) for GKE Autopilot:

```bash
gcloud artifacts repositories create loghunt \
  --repository-format=docker \
  --location="$REGION" \
  --description="LogHunt v2 container images"

gcloud auth configure-docker "${REGION}-docker.pkg.dev"

docker build --platform linux/amd64 -f infra/docker/Dockerfile.web -t "${REGION}-docker.pkg.dev/${PROJECT_ID}/loghunt/web:1.0.0" .
docker build --platform linux/amd64 -f services/api-gateway/Dockerfile -t "${REGION}-docker.pkg.dev/${PROJECT_ID}/loghunt/api-gateway:1.0.0" .
docker build --platform linux/amd64 -f services/identity-service/Dockerfile -t "${REGION}-docker.pkg.dev/${PROJECT_ID}/loghunt/identity-service:1.0.0" .
docker build --platform linux/amd64 -f services/records-service/Dockerfile -t "${REGION}-docker.pkg.dev/${PROJECT_ID}/loghunt/records-service:1.0.0" .
docker build --platform linux/amd64 -f services/audit-service/Dockerfile -t "${REGION}-docker.pkg.dev/${PROJECT_ID}/loghunt/audit-service:1.0.0" .

for svc in web api-gateway identity-service records-service audit-service; do
  docker push "${REGION}-docker.pkg.dev/${PROJECT_ID}/loghunt/${svc}:1.0.0"
done
```

---

## 3. Provision Cloud SQL PostgreSQL 16 (Private IP)

Pass `--edition=ENTERPRISE` when using shared-core tiers like `db-f1-micro`:

```bash
# One-time VPC peering for Private Service Access
gcloud compute addresses create google-managed-services-default \
  --global --purpose=VPC_PEERING --prefix-length=16 --network=default
gcloud services vpc-peerings connect \
  --service=servicenetworking.googleapis.com \
  --ranges=google-managed-services-default --network=default

# Create PostgreSQL 16 instance (Private IP only)
gcloud sql instances create loghunt-pg \
  --edition=ENTERPRISE \
  --database-version=POSTGRES_16 \
  --tier=db-f1-micro \
  --region="$REGION" \
  --network=default \
  --no-assign-ip

# Create 3 isolated databases and least-privilege users
for db in identity_db records_db audit_db; do
  gcloud sql databases create "$db" --instance=loghunt-pg
done

export ID_PW=$(openssl rand -hex 20)
export REC_PW=$(openssl rand -hex 20)
export AUD_PW=$(openssl rand -hex 20)

gcloud sql users create identity_user --instance=loghunt-pg --password="$ID_PW"
gcloud sql users create records_user  --instance=loghunt-pg --password="$REC_PW"
gcloud sql users create audit_user    --instance=loghunt-pg --password="$AUD_PW"
```

---

## 4. Run Initial Database Schema Migrations

Import the 3 SQL migration files via a temporary GCS bucket in `$REGION`:

```bash
export MIGRATION_BUCKET="gs://${PROJECT_ID}-loghunt-migrations"

gcloud storage buckets create "$MIGRATION_BUCKET" --location="$REGION" --uniform-bucket-level-access
gcloud storage cp services/identity-service/migrations/001_init_identity.sql "$MIGRATION_BUCKET/"
gcloud storage cp services/records-service/migrations/001_init_records.sql "$MIGRATION_BUCKET/"
gcloud storage cp services/audit-service/migrations/001_init_audit.sql "$MIGRATION_BUCKET/"

export SQL_SA=$(gcloud sql instances describe loghunt-pg --format='value(serviceAccountEmailAddress)')
gcloud storage buckets add-iam-policy-binding "$MIGRATION_BUCKET" \
  --member="serviceAccount:${SQL_SA}" \
  --role="roles/storage.objectViewer"

gcloud sql import sql loghunt-pg "${MIGRATION_BUCKET}/001_init_identity.sql" --database=identity_db --user=identity_user --quiet
gcloud sql import sql loghunt-pg "${MIGRATION_BUCKET}/001_init_records.sql"  --database=records_db  --user=records_user  --quiet
gcloud sql import sql loghunt-pg "${MIGRATION_BUCKET}/001_init_audit.sql"    --database=audit_db    --user=audit_user    --quiet

gcloud storage rm -r "$MIGRATION_BUCKET"
```

---

## 5. Store Secrets in GCP Secret Manager

```bash
export SQL_PRIVATE_IP=$(gcloud sql instances describe loghunt-pg --format='value(ipAddresses[0].ipAddress)')

openssl rand -hex 32 > /tmp/records-enc-key.txt
openssl genpkey -algorithm Ed25519 -out /tmp/ed25519-private.pem

# Cloud SQL Private IP TLS: set DB_SSL_REJECT_UNAUTHORIZED=false (or mount Cloud SQL server CA via DB_SSL_CA_PEM)
printf "postgres://identity_user:%s@%s:5432/identity_db?sslmode=require" "$ID_PW" "$SQL_PRIVATE_IP" | \
  gcloud secrets create loghunt-identity-db-url --data-file=-
printf "postgres://records_user:%s@%s:5432/records_db?sslmode=require" "$REC_PW" "$SQL_PRIVATE_IP" | \
  gcloud secrets create loghunt-records-db-url --data-file=-
printf "postgres://audit_user:%s@%s:5432/audit_db?sslmode=require" "$AUD_PW" "$SQL_PRIVATE_IP" | \
  gcloud secrets create loghunt-audit-db-url --data-file=-

gcloud secrets create loghunt-records-enc-key --data-file=/tmp/records-enc-key.txt
gcloud secrets create loghunt-ed25519-private-key --data-file=/tmp/ed25519-private.pem
rm -f /tmp/records-enc-key.txt /tmp/ed25519-private.pem
```

---

## 6. Create GKE Autopilot Cluster & Static IP (TLS)

```bash
gcloud container clusters create-auto loghunt-cluster \
  --region="$REGION" \
  --release-channel=regular

gcloud container clusters get-credentials loghunt-cluster --region="$REGION"

# Reserve a global static IP for the GKE Ingress
gcloud compute addresses create loghunt-ip --global
export INGRESS_IP=$(gcloud compute addresses describe loghunt-ip --global --format='value(address)')

# Use your custom domain (or <INGRESS_IP>.nip.io if you don't own a domain)
export DOMAIN="${INGRESS_IP}.nip.io"
```

---

## 7. Configure Workload Identity, Sync Secrets & Deploy

```bash
# 1. Bind Workload Identity IAM
gcloud iam service-accounts create loghunt-workload --display-name="LogHunt GKE Workload"

for secret in loghunt-identity-db-url loghunt-records-db-url loghunt-audit-db-url loghunt-records-enc-key loghunt-ed25519-private-key; do
  gcloud secrets add-iam-policy-binding "$secret" \
    --member="serviceAccount:loghunt-workload@${PROJECT_ID}.iam.gserviceaccount.com" \
    --role="roles/secretmanager.secretAccessor"
done

gcloud iam service-accounts add-iam-policy-binding \
  "loghunt-workload@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/iam.workloadIdentityUser" \
  --member="serviceAccount:${PROJECT_ID}.svc.id.goog[loghunt/loghunt-workload]"

# 2. Replace placeholders locally in infra/k8s/overlays/gcp/ (do not commit personal IDs/IPs)
find infra/k8s/overlays/gcp -type f -name '*.yaml' -exec sed -i '' \
  -e "s/PROJECT_ID/${PROJECT_ID}/g" \
  -e "s/loghunt\.example\.ca/${DOMAIN}/g" {} +

# 3. Create namespace & Kubernetes Secret from Secret Manager
kubectl create namespace loghunt --dry-run=client -o yaml | kubectl apply -f -

ID_DB=$(gcloud secrets versions access latest --secret=loghunt-identity-db-url)
REC_DB=$(gcloud secrets versions access latest --secret=loghunt-records-db-url)
AUD_DB=$(gcloud secrets versions access latest --secret=loghunt-audit-db-url)
ENC_KEY=$(gcloud secrets versions access latest --secret=loghunt-records-enc-key)
ED_KEY=$(gcloud secrets versions access latest --secret=loghunt-ed25519-private-key)

kubectl -n loghunt create secret generic loghunt-gcp-secrets \
  --from-literal=identity-db-url="$ID_DB" \
  --from-literal=records-db-url="$REC_DB" \
  --from-literal=audit-db-url="$AUD_DB" \
  --from-literal=records-enc-key="$ENC_KEY" \
  --from-literal=ed25519-private-key="$ED_KEY" \
  --dry-run=client -o yaml | kubectl apply -f -

# 4. Deploy with Kustomize
kubectl apply -k infra/k8s/overlays/gcp
```

> **SMTP Relay for Email Verification & Magic Links**: Email-based account creation requires email verification before activation. In `infra/k8s/overlays/gcp/patches/identity-service.yaml`, set `MAILER_MODE=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_SECURE=true`, and provide `SMTP_USER` / `SMTP_PASS` from Secret Manager before enabling email registration/magic links.

---

## 8. Verify Deployment & HTTPS

```bash
kubectl -n loghunt get pods,ingress,managedcertificate
```

Once `ManagedCertificate` status changes from `Provisioning` to `Active` (~10–15 minutes):

```bash
curl -i "https://${DOMAIN}/api/v1/health"
```
