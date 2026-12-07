# LogHunt

A free, open-source, local-first web application for **Service Canada Employment Insurance (EI)** regular benefits claimants to log daily job search efforts and export audit-ready records.

> **Disclaimer**: LogHunt is an independent open-source utility and is **not affiliated with Service Canada** or the Government of Canada. It does not constitute legal advice or guarantee EI audit outcomes.

## Privacy & Security Guarantees (v1)

- **Local-First & Zero Server PII**: All job search entries stay exclusively on your device (in browser IndexedDB). No accounts, no backend servers, and zero analytics/telemetry.
- **Permanent SIN Prohibition**: LogHunt has no Social Insurance Number (SIN) field, never stores SINs, and actively blocks saving if a 9-digit SIN pattern is entered. Exported Audit PDFs include a blank handwritten SIN box for mailed submissions only.
- **MSCA-Ready Audit Exports**: Generates unencrypted, chronological US Letter PDFs (under Service Canada's 5 MB My Service Canada Account upload limit) and OWASP-neutralized CSV spreadsheets.
- **6-Year Portability**: Export and restore schema-versioned (`1.0.0`) JSON backups for 6-year offline archiving and future v2 cloud-sync migration.

## Local Development & Verification

Prerequisites: **Node.js 22+** and **npm 10+**.

```bash
# Install dependencies
npm ci

# Start development server
npm run dev

# Build static production bundle (with offline PWA precaching & production CSP)
npm run build
npm run preview

# Quality, security & test checks
npm run audit
npm run typecheck
npm run test
npm run test:e2e
```

## Architecture & Contracts

- **v1 Data Model**: [specs/001-ei-job-search-log/data-model.md](specs/001-ei-job-search-log/data-model.md)
- **Portable Backup Schema (`1.0.0`)**: [specs/001-ei-job-search-log/contracts/portable-backup.schema.json](specs/001-ei-job-search-log/contracts/portable-backup.schema.json)
- **Export & Persistence Contracts**: [specs/001-ei-job-search-log/contracts/audit-export-contract.md](specs/001-ei-job-search-log/contracts/audit-export-contract.md)
- **v2 Gateway OpenAPI**: [specs/002-cloud-rbac-persistence/contracts/gateway-api.openapi.yaml](specs/002-cloud-rbac-persistence/contracts/gateway-api.openapi.yaml)
- **v2 Internal Service OpenAPI**: [specs/002-cloud-rbac-persistence/contracts/internal-services.openapi.yaml](specs/002-cloud-rbac-persistence/contracts/internal-services.openapi.yaml)
- **v2 RBAC Matrix**: [specs/002-cloud-rbac-persistence/contracts/rbac-matrix.md](specs/002-cloud-rbac-persistence/contracts/rbac-matrix.md)
- **Architecture Decision Records**: [docs/adr/](docs/adr/)
- **Local & GCP Deployment Runbook**: [docs/runbooks/local-and-gcp-deployment.md](docs/runbooks/local-and-gcp-deployment.md)
- **GCP `gcloud` Step-by-Step Guide**: [docs/runbooks/gcp-gcloud-deployment.md](docs/runbooks/gcp-gcloud-deployment.md)

## v2 Cloud Sync & Microservice Architecture

LogHunt v2 preserves v1's zero-account local-first IndexedDB workspace by default and adds optional opt-in encrypted cloud persistence with RBAC:

- **Microservices**: [`services/api-gateway`](services/api-gateway/README.md), [`services/identity-service`](services/identity-service/README.md), [`services/records-service`](services/records-service/README.md), [`services/audit-service`](services/audit-service/README.md), and shared [`packages/contracts`](packages/contracts).
- **Security & Privacy**: Ed25519 JWKS JWTs, `HttpOnly` rotating refresh cookies, `scrypt` password hashing, single-use magic links, optional Google OIDC (`email_verified: true`), AES-256-GCM field encryption, privacy-restricted `admin` role (`403` blocked from claimant job logs), and SHA-256 hash-chained PII-free audit logs.
- **Local Docker Compose Quickstart**:
  ```bash
  cp infra/docker/.env.example infra/docker/.env
  docker compose -f infra/docker/docker-compose.yml up --build
  ```
- **GCP GKE Autopilot (`northamerica-northeast1`)**:
  ```bash
  kubectl kustomize infra/k8s/overlays/gcp
  kubectl apply -k infra/k8s/overlays/gcp
  ```

## Roadmap

- **v1**: Local-first, English-only, responsive desktop & mobile web app with Service Canada Audit PDF/CSV export, 6-year portable JSON backups, and offline PWA support.
- **v2 (Current)**: Opt-in encrypted cloud persistence, Email+Password / Magic Link / Google OIDC authentication, two-role RBAC (`claimant`, privacy-restricted `admin`), one-click local-to-cloud migration, and Docker Compose + GCP GKE Autopilot deployment.
- **v2 (Planned / Optional)**: Microservice + Auth/RBAC cloud-sync backend (per [LogHunt Constitution v1.1.0](.specify/memory/constitution.md)), bilingual English/French support, Quebec Law 25 compliance, and companion mobile apps sharing the `1.0.0` portable backup contract.


## Deployment: GitHub Pages (Frontend) + Google Cloud (Backend)

LogHunt separates its static web frontend from its cloud-hosted backend microservices:

- **Static Frontend (`src/`, `public/`, `index.html`)**: Built by `npm run build` into `dist/` (with `dist/404.html` SPA fallback) and published to **GitHub Pages** via `.github/workflows/deploy-pages.yml`. No backend code or credentials are included in `dist/`.
- **Cloud Backend (`services/`, `packages/contracts/`, `infra/`)**: Deployed independently to **Google Cloud** (Cloud Run).

### GitHub Pages Setup

1. In GitHub **Settings → Pages**, set **Source** to **GitHub Actions**.
2. In **Settings → Secrets and variables → Actions → Variables**, configure:
   - `VITE_API_BASE_URL`: Your Google Cloud `api-gateway` HTTPS URL (optional for local-first offline mode).
   - `VITE_BASE_PATH`: Subpath for GitHub Pages (defaults to `/<repo-name>/`; set to `/` if using a custom domain).
3. On the Google Cloud `api-gateway` service, set `CORS_ALLOWED_ORIGINS` to your GitHub Pages origin (e.g., `https://<username>.github.io`).
4. Push to `main` (or run **Deploy Frontend to GitHub Pages** manually) to publish.
