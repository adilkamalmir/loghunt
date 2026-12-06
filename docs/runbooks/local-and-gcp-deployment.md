# LogHunt Deployment Runbook: Local Docker Compose & GCP GKE Autopilot

## 1. Local Multi-Service Stack (Docker Compose)
Prerequisites: Docker Engine / Docker Desktop with Compose v2.

```bash
# 1. Configure local environment variables
cp infra/docker/.env.example infra/docker/.env
# Populate Ed25519 keypairs and 32-byte base64 AES-256-GCM field key in infra/docker/.env

# 2. Validate compose configuration
docker compose -f infra/docker/docker-compose.yml config

# 3. Build and start all services (web, api-gateway, 3 microservices, 3 PostgreSQL 16 DBs, Mailpit/SMTP)
docker compose -f infra/docker/docker-compose.yml up --build
```

- Web UI & API Gateway: `http://localhost:8080`
- Local SMTP capture UI (verification & magic-link emails): `http://localhost:8025`
- Health endpoint: `GET http://localhost:8080/api/v1/health`

## 2. GCP GKE Autopilot Deployment (`northamerica-northeast1` — Montreal)
### Prerequisites
- `gcloud` CLI authenticated against target GCP project.
- GKE Autopilot cluster in `northamerica-northeast1` (Canadian data residency).
- Cloud SQL PostgreSQL 16 instance(s) on Private IP with 3 isolated databases: `identity_db`, `records_db`, `audit_db`.
- Secret Manager entries for:
  - `identity-db-url`, `records-db-url`, `audit-db-url`
  - `jwt-private-key-pem`, `jwt-public-key-pem`, `internal-service-private-key-pem`
  - `field-encryption-keys-json` (versioned AES-256-GCM keyring)
  - `smtp-credentials`, `google-oidc-credentials` (optional)

### Manifest Validation & Rollout
```bash
# Validate rendered Kubernetes manifests
kubectl kustomize infra/k8s/overlays/gcp

# Apply to GKE Autopilot cluster
kubectl apply -k infra/k8s/overlays/gcp

# Verify rollouts and network policies
kubectl -n loghunt rollout status deployment/api-gateway
kubectl -n loghunt rollout status deployment/identity-service
kubectl -n loghunt rollout status deployment/records-service
kubectl -n loghunt rollout status deployment/audit-service
kubectl -n loghunt get networkpolicy
```

## 3. Key Rotation & Incident Response
- **Field Encryption Key Rotation**: Update `RECORDS_ENCRYPTION_KEY_HEX` and increment `RECORDS_ENCRYPTION_KEY_VERSION` (e.g., `v2`) in GCP Secret Manager / `.env`, then roll `records-service`. Existing `"v1"` rows remain identifiable by `encryption_key_version`.
- **Audit Integrity Check**: Sign in as `admin` and trigger **Verify Hash Chain** (`GET /api/v1/admin/audit-events/verify`) to confirm `valid: true`.
- **Emergency Session Revocation**: Users can click **Sign Out All Devices** (`POST /api/v1/auth/logout-all`) to increment `token_version` and revoke all refresh tokens immediately.
