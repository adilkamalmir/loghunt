# Quickstart & Validation Guide: Secure Cloud-Persisted EI Records with RBAC

**Feature**: `002-cloud-rbac-persistence` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

This guide defines how to run LogHunt's microservice stack locally (Docker Compose), validate GCP Kubernetes manifests (`kustomize`), and execute all security, RBAC, migration, and privacy validation scenarios end-to-end.

## Prerequisites

- **Local Development & Deployment**: Node.js 22+, npm 10+, Docker Desktop / Docker Engine 24+ (with Docker Compose v2)
- **GCP Deployment Validation**: `kubectl` (with built-in Kustomize), `gcloud` CLI, GCP project with GKE Autopilot, Cloud SQL (PostgreSQL 16), and Secret Manager enabled in `northamerica-northeast1` (Montreal, Quebec, Canada)

## 1. Run Full Microservice Stack Locally (Docker Compose)

```bash
# Copy local environment template (never commit real secrets)
cp infra/docker/.env.example infra/docker/.env

# Build and launch web frontend + 4 microservices + 3 isolated PostgreSQL DBs + Mailpit
docker compose -f infra/docker/docker-compose.yml up --build -d

# Endpoints:
#   Web App & API Gateway:  http://localhost:8080
#   Mailpit (Local Email):  http://localhost:8025  (verification, password reset & magic links)
```

## 2. Validate GCP Kubernetes Manifests (GKE Autopilot — `northamerica-northeast1`)

```bash
# Render & validate production GCP overlay (including NetworkPolicies, non-root securityContexts, Secret Manager CSI)
kubectl kustomize infra/k8s/overlays/gcp > /tmp/loghunt-gcp-rendered.yaml

# Apply to a connected GKE Autopilot cluster in northamerica-northeast1:
# kubectl apply -k infra/k8s/overlays/gcp
```

## 3. Automated Test & Security Verification Commands

```bash
npm run typecheck           # Strict TypeScript check across web, packages/contracts, and all 4 services
npm run test                # Unit, contract, RBAC/IDOR, SIN validation, encryption & audit hash-chain tests
npm run test:integration    # Multi-service API Gateway -> Identity -> Records -> Audit flows
npm run test:e2e            # Playwright dual-mode (local-first + cloud login/migration/RBAC/deletion)
npm run audit               # Dependency vulnerability scan (--audit-level=moderate)
```

## 4. End-to-End Validation Scenarios

### Scenario 1 — Multi-Method Auth, Explicit Consent & Cross-Device Persistence (US1, SC-001, SC-002)
1. Open `http://localhost:8080`. Confirm zero-account local-first mode remains immediately usable (`FR-004`).
2. Click **Sign In / Cloud Sync** → register with Email + Password; verify registration is blocked until the unbundled, unchecked privacy consent checkbox is explicitly checked (`FR-017`).
3. Open Mailpit (`http://localhost:8025`), click the email verification link, and sign in.
4. Also verify passwordless **Magic Link** login via Mailpit (and confirm re-using the same link fails closed).
5. Save an EI job search entry on Browser A, sign in to the same account on Browser B (incognito), and confirm the entry appears within 5 seconds with 100% fidelity.

### Scenario 2 — RBAC, IDOR Denial, Admin Privacy Wall & Audit Hash Chain (US2, SC-003, SC-004)
1. Using Claimant A's session, attempt `GET`/`PUT`/`DELETE /api/v1/entries/<claimant-B-entry-id>`. Confirm uniform denial and zero data leak.
2. Using Claimant A's session, attempt `GET /api/v1/admin/audit-events` and `PUT /api/v1/admin/users/<id>/roles`. Confirm `403 Forbidden`.
3. Sign in as an `admin` account:
   - Attempt `GET /api/v1/entries`. Confirm `403 Forbidden` (admin cannot read claimant job logs per [contracts/rbac-matrix.md](./contracts/rbac-matrix.md)).
   - Attempt to demote the sole active `admin`. Confirm `409 Conflict` (`last_admin_protected`).
   - Open `GET /api/v1/admin/audit-events` and `GET /api/v1/admin/audit-events/verify`. Confirm all denials were logged with zero PII/emails/notes and hash-chain verification returns valid.
4. Submit a 9-digit SIN (`123-456-789`) directly to `POST /api/v1/entries`. Confirm server-side `400` rejection and zero persistence.

### Scenario 3 — Local-to-Cloud Migration & 6-Year Portable Ownership (US3, SC-005)
1. Create 2 entries in v1 local-first mode and download a `1.0.0` portable backup.
2. Sign in to a cloud account and import the backup twice in **Merge** mode. Confirm 2 added on first import, 0 added / 2 skipped on second import.
3. Export an Audit Template PDF (<5 MB, unencrypted, blank SIN box) and a `1.0.0` portable backup from cloud records.

### Scenario 4 — Session Revocation & Permanent Account Deletion (US4, SC-006)
1. Sign in on two browsers, trigger **Sign Out All Devices** from Browser A, and verify Browser B's next request is immediately rejected (`401`).
2. Trigger **Delete My Cloud Account & Data** with explicit confirmation.
3. Confirm sign-in fails, all encrypted rows in `records_db` for that `owner_id` are purged (`0` rows), and `audit_db` records only a redacted `account.deleted` event.
