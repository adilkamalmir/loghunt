# Implementation Plan: Secure Cloud-Persisted EI Records with RBAC

**Branch**: `002-cloud-rbac-persistence` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-cloud-rbac-persistence/spec.md`

## Summary

Extend LogHunt from v1 local-first mode into a dual-mode, microservice-backed cloud application deployable both **locally via Docker Compose** and **on GCP via Kubernetes (GKE Autopilot + Kustomize in `northamerica-northeast1`, Montreal)**. The backend consists of four independently deployable TypeScript/Fastify microservices (`api-gateway`, `identity-service`, `records-service`, `audit-service`) backed by three strictly isolated PostgreSQL 16 databases, enforcing multi-method authentication (email+password, passwordless magic link, optional Google OIDC), defense-in-depth two-role RBAC (`claimant`, privacy-restricted `admin`) with object-level ownership checks, AES-256-GCM field encryption at rest, server-side permanent SIN prohibition, SHA-256 hash-chained PII-free security audit logs, explicit unbundled consent, full account deletion, and 1:1 `1.0.0` portable backup interoperability with v1 local-first mode.

## Technical Context

**Language/Version**: TypeScript 5.x (strict mode) on Node.js 22+ (verified locally on Node 25.8.1 / npm 11.11.0) across web client, shared contracts, and all 4 microservices

**Primary Dependencies**:
- *Backend services*: Fastify 5, `@fastify/helmet`, `@fastify/cors`, `@fastify/cookie`, `@fastify/rate-limit`, `pg` (parameterized PostgreSQL client), `zod`, `jose` (Ed25519 JWT signing, JWKS, Google OIDC verification), `nodemailer` (pluggable SMTP for verification/reset/magic links), `pino` (redacting structured JSON logger), Node built-in `node:crypto` (`scrypt`, `AES-256-GCM`, `SHA-256`)
- *Web client*: Existing React 19, Vite 6, Tailwind CSS v4, Zod, `jsPDF` + `jspdf-autotable`, `vite-plugin-pwa`

**Storage**: Three strictly isolated PostgreSQL 16 databases (`identity_db`, `records_db`, `audit_db`) — separate containers in local Docker Compose; separate databases with least-privilege DB roles on GCP Cloud SQL (`northamerica-northeast1`) — plus v1 browser IndexedDB retained for local-first mode

**Testing**: Vitest (unit, Zod/SIN/encryption security tests, OpenAPI/RBAC contract tests, Fastify `app.inject()` IDOR & last-admin tests, multi-service integration tests) + Playwright (desktop & mobile dual-mode E2E) + `kubectl kustomize` & `docker compose config` infrastructure validation

**Target Platform**: Dual deployment — Local (Docker Compose with Nginx web frontend, 4 microservices, 3 PostgreSQL containers, Mailpit) and GCP (GKE Autopilot + Cloud SQL + Secret Manager + Managed TLS Ingress in `northamerica-northeast1`, Montreal, Quebec, Canada)

**Project Type**: Multi-service web application (existing React static frontend + narrowly scoped `packages/contracts` + 4 independently deployable microservices under `services/` + `infra/docker/` & `infra/k8s/`)

**Performance Goals**: New user registration + consent + first cloud entry in <2 minutes (`SC-001`); cross-device entry sync visible within <5 seconds (`SC-002`); permanent account purge in <60 seconds (`SC-006`); bounded pagination (`limit <= 100`) and gateway timeouts (`<= 5s`)

**Constraints**: Zero cross-service DB access; zero PII/tokens/entry payloads in logs or audit events; permanent SIN prohibition client + server; AES-256-GCM field encryption + TLS 1.2+ in transit; Canadian data residency (`northamerica-northeast1`); `admin` role strictly blocked from reading claimant job-search entries; zero-trust signed service-to-service JWTs; non-root read-only containers and Kubernetes `NetworkPolicy`

**Scale/Scope**: Free/open-source Canadian EI public utility scaling cleanly from single-machine Docker Compose to GKE Autopilot multi-replica pods; 4 microservices, 2 RBAC roles (`claimant`, `admin`), 4 prioritized user stories

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Evaluated against [LogHunt Constitution v1.1.0](../../.specify/memory/constitution.md):

| Principle / Constraint | Pre-Research Gate | Post-Design Re-Check | Verification Basis |
|------------------------|-------------------|----------------------|--------------------|
| **I. Security-First Architecture** | PASS | PASS | Deny-by-default RBAC, K8s `NetworkPolicy`, non-root read-only containers, strict Helmet/CSP/HSTS headers, rate limiting, fail-closed errors without stack traces, GCP Secret Manager (zero hardcoded secrets). |
| **II. User Privacy & Data Protection** | PASS | PASS | Data minimization, TLS 1.2+ in transit, Cloud SQL + AES-256-GCM field encryption at rest, `pino` PII redaction, permanent SIN prohibition (client + server), explicit unbundled consent, `northamerica-northeast1` (Montreal) residency, full account/record deletion. |
| **III. Strict Input Validation** | PASS | PASS | Shared Zod allow-list schemas at `api-gateway` and every owning service, parameterized SQL (`pg`), 5 MB backup limit, pagination bounds (`<= 100`), safe `http`/`https` URLs, server-side SIN rejection. |
| **IV. Microservice Architecture** | PASS | PASS | 4 independently buildable/testable/deployable services (`api-gateway`, `identity-service`, `records-service`, `audit-service`) with 3 strictly private PostgreSQL databases (`identity_db`, `records_db`, `audit_db`), versioned OpenAPI 3.1 contracts, gateway timeouts/retries/circuit breaker, and narrowly scoped `packages/contracts`. |
| **V. Authentication & RBAC** | PASS | PASS | Short-lived Ed25519 JWTs + revocable HttpOnly refresh cookies, 3 auth methods (`FR-001`), deny-by-default RBAC (`claimant`, privacy-restricted `admin`) verified at gateway AND owning services, `owner_id` ownership checks, last-admin guard, zero-trust signed service JWTs, and SHA-256 hash-chained audit events. |
| **VI. Comprehensive Documentation** | PASS | PASS | OpenAPI 3.1 contracts ([gateway-api.openapi.yaml](./contracts/gateway-api.openapi.yaml), [internal-services.openapi.yaml](./contracts/internal-services.openapi.yaml)), [rbac-matrix.md](./contracts/rbac-matrix.md), [data-model.md](./data-model.md), [research.md](./research.md), [quickstart.md](./quickstart.md), plus per-service READMEs, ADRs, and GCP/Docker runbooks in implementation. |
| **Zero-Trust, Observability & Dual-Mode Portability** | PASS | PASS | Signed service JWTs + K8s `NetworkPolicy`, redacted structured logs + `/health` + `X-Correlation-Id`, v1 local-first mode preserved alongside `1.0.0` portable backup migration. |

**Gate Result**: PASS (pre-research and post-design). Zero unjustified violations.

## Project Structure

### Documentation (this feature)

```text
specs/002-cloud-rbac-persistence/
├── plan.md                                  # This file (/speckit-plan output)
├── research.md                              # Phase 0 architecture, crypto & infra decisions
├── data-model.md                            # Phase 1 per-service schemas, encryption & transitions
├── quickstart.md                            # Phase 1 Docker Compose, GCP Kustomize & validation guide
├── checklists/
│   └── requirements.md                      # Specification quality checklist (16/16 PASS)
├── contracts/
│   ├── gateway-api.openapi.yaml             # OpenAPI 3.1 external API contract
│   ├── internal-services.openapi.yaml       # OpenAPI 3.1 zero-trust internal service contracts
│   └── rbac-matrix.md                       # Explicit RBAC role & ownership permission matrix
└── tasks.md                                 # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code & Infrastructure (repository root)

```text
packages/
└── contracts/                               # Narrowly scoped versioned shared contracts (zero DB coupling)
    ├── package.json
    └── src/
        ├── domain.ts                        # Shared EI entry enums, Zod allow-list schemas & SIN detector
        ├── backup.ts                        # Versioned 1.0.0 PortableBackupEnvelope schema
        ├── rbac.ts                          # RoleName, permission definitions & JWT claim types
        ├── audit.ts                         # Strict PII-free SecurityAuditEvent schema & hash-chain helper
        └── security.ts                      # Redacting pino logger factory, correlation ID & JWKS verifier

services/
├── api-gateway/                             # Edge BFF, rate limiting, central JWT/RBAC check, resilient proxy
│   ├── Dockerfile
│   ├── README.md
│   ├── package.json
│   └── src/
│       ├── app.ts                           # Fastify app, helmet/CORS/rate-limit, error handler
│       ├── authMiddleware.ts                # Central JWT verification & RBAC pre-check
│       ├── proxy.ts                         # Downstream HTTP client with timeout, bounded retry, circuit breaker
│       └── routes.ts                        # /api/v1/* routing to identity, records & audit services
├── identity-service/                        # Auth (email+pw, magic link, Google OIDC), sessions, consent, RBAC
│   ├── Dockerfile
│   ├── README.md
│   ├── package.json
│   ├── migrations/001_init_identity.sql     # Private identity_db schema
│   └── src/
│       ├── app.ts
│       ├── db.ts                            # Parameterized pg pool (identity_db only)
│       ├── crypto.ts                        # scrypt password hashing, SHA-256 token hashing, Ed25519 JWT/JWKS
│       ├── mailer.ts                        # Pluggable SMTP adapter (Mailpit locally, SMTP/API on GCP)
│       ├── googleOidc.ts                    # PKCE + Google JWKS ID token verification
│       ├── routes/auth.ts                   # register, verify, login, reset, magic-link, google, refresh, logout
│       ├── routes/account.ts                # GET /account, DELETE /account (orchestrates records purge)
│       └── routes/adminUsers.ts             # admin-only user role listing & last-admin-guarded role updates
├── records-service/                         # Encrypted cloud EI entries, ownership isolation, 1.0.0 backup API
│   ├── Dockerfile
│   ├── README.md
│   ├── package.json
│   ├── migrations/001_init_records.sql      # Private records_db schema (composite PK owner_id + id)
│   └── src/
│       ├── app.ts
│       ├── db.ts                            # Parameterized pg pool (records_db only)
│       ├── fieldCrypto.ts                   # AES-256-GCM envelope encryption/decryption for sensitive fields
│       ├── routes/entries.ts                # claimant-only CRUD with strict owner_id checks & SIN rejection
│       ├── routes/backup.ts                 # claimant-only 1.0.0 backup export & atomic merge/replace import
│       └── routes/internalPurge.ts          # Zero-trust service-JWT DELETE /internal/v1/users/:userId/records
└── audit-service/                           # Append-only SHA-256 hash-chained security audit trail
    ├── Dockerfile
    ├── README.md
    ├── package.json
    ├── migrations/001_init_audit.sql        # Private audit_db append-only schema
    └── src/
        ├── app.ts
        ├── db.ts                            # Parameterized pg pool (audit_db only)
        ├── hashChain.ts                     # Canonical SHA-256 chain computation & full-chain verifier
        ├── routes/internalEvents.ts         # Zero-trust service-JWT POST /internal/v1/audit-events
        └── routes/adminAudit.ts             # admin-only GET /v1/audit-events & /verify

src/                                         # Existing React web client (v1 local-first preserved + v2 cloud opt-in)
├── storage/
│   ├── entryStore.ts                        # Existing v1 port interface (reused unchanged!)
│   ├── indexedDbStore.ts                    # Existing v1 local-first store
│   ├── memoryStore.ts                       # Existing v1 fallback store
│   └── cloudApiStore.ts                     # New v2 EntryStore implementation talking to /api/v1/entries & /backup
└── components/
    ├── AuthModal.tsx                        # Sign-in/Register (email+pw, magic link, Google), unbundled consent
    ├── AccountDrawer.tsx                    # Mode switch (Local vs Cloud), migration, logout-all, delete account
    └── AdminPanel.tsx                       # Admin-only role manager, redacted audit viewer & chain verify

infra/
├── docker/
│   ├── docker-compose.yml                   # Full local stack: web + 4 services + 3 isolated Postgres + Mailpit
│   ├── Dockerfile.web                       # Multi-stage Vite build -> hardened non-root Nginx serving SPA + proxy
│   ├── nginx.conf                           # Strict CSP/security headers + /api/v1 proxy to api-gateway
│   └── .env.example                         # Local dev configuration template (no production secrets)
└── k8s/
    ├── base/                                # Portable Kubernetes manifests (Deployments, Services, NetworkPolicies, ConfigMaps)
    │   ├── kustomization.yaml
    │   ├── namespace.yaml
    │   ├── network-policies.yaml            # Zero-trust pod-to-pod allow-list policies
    │   ├── web.yaml
    │   ├── api-gateway.yaml
    │   ├── identity-service.yaml
    │   ├── records-service.yaml
    │   └── audit-service.yaml
    └── overlays/
        └── gcp/                             # GCP GKE Autopilot overlay (northamerica-northeast1, Cloud SQL, Secret Manager, Managed TLS Ingress)
            ├── kustomization.yaml
            ├── ingress-gcp.yaml
            ├── secret-provider-class.yaml
            └── patches/

docs/
├── adr/                                     # ADRs (0003 microservice & GCP K8s/Compose, 0004 auth/RBAC/encryption)
└── runbooks/
    └── local-and-gcp-deployment.md          # Operational runbook for Docker Compose & GCP GKE Autopilot

tests/
├── unit/                                    # Existing v1 tests + crypto, hash-chain, RBAC policy unit tests
├── contract/                                # Existing v1 backup tests + OpenAPI & RBAC matrix contract tests
├── integration/                             # Multi-service auth, IDOR denial, admin privacy wall, purge & migration tests
└── e2e/                                     # Existing v1 tests + v2 dual-mode cloud E2E flows
```

**Structure Decision**: NPM workspaces monorepo extending the existing root web application with `packages/contracts`, `services/{api-gateway,identity-service,records-service,audit-service}`, and `infra/{docker,k8s}`. This keeps v1 local-first mode (`src/`) completely intact and backward-compatible while giving every microservice its own `package.json`, `Dockerfile`, `README.md`, and private PostgreSQL schema so each service is independently buildable, testable, deployable, and scalable locally (Docker Compose) and on GCP (GKE Autopilot).

## Complexity Tracking

No Constitution Check violations. All six Core Principles and Security & Architectural Constraints of LogHunt Constitution v1.1.0 are satisfied without exceptions.
