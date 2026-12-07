---

description: "Actionable, dependency-ordered task list for Secure Cloud-Persisted EI Records with RBAC (LogHunt v2)"
---

# Tasks: Secure Cloud-Persisted EI Records with RBAC

**Input**: Design documents from `/specs/002-cloud-rbac-persistence/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/gateway-api.openapi.yaml`, `contracts/internal-services.openapi.yaml`, `contracts/rbac-matrix.md`, `quickstart.md`, `.specify/memory/constitution.md` (v1.1.0)

**Tests**: Included per LogHunt Constitution v1.1.0 Development Workflow & Quality Gates (Gate 3: schema validation, injection resistance, auth failures, RBAC & ownership denials; Gate 4: inter-service contract & DB isolation verification; Gate 5: per-service READMEs, OpenAPI/RBAC docs, ADRs, and deployment runbooks).

**Organization**: Tasks are organized by user story (US1–US4) across 4 independently deployable microservices (`api-gateway`, `identity-service`, `records-service`, `audit-service`), `packages/contracts`, the existing React web client (`src/`), and dual-target infrastructure (`infra/docker/` for local Docker Compose + `infra/k8s/` for GCP GKE Autopilot in `northamerica-northeast1`).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label (`[US1]`, `[US2]`, `[US3]`, `[US4]`) — used in user story phases only
- Every task includes exact file paths and explicitly cites `specs/002-cloud-rbac-persistence/data-model.md` using `Entity.field` for all constrained fields

## Path Conventions

- NPM workspaces monorepo: `src/` (web client), `packages/contracts/`, `services/{api-gateway,identity-service,records-service,audit-service}/`, `infra/{docker,k8s}/`, `tests/`, `docs/`

---

## Phase 1: Setup (Workspace, Microservice Skeleton & Dual-Target Infra)

**Purpose**: Configure npm workspaces, strict TypeScript/Vitest configs, hardened multi-stage container builds, local Docker Compose stack, and GCP GKE Autopilot Kustomize manifests.

- [X] T001 Configure npm workspaces (`packages/contracts`, `services/*`) and pinned backend dependencies (`fastify`, `@fastify/helmet`, `@fastify/cors`, `@fastify/cookie`, `@fastify/rate-limit`, `pg`, `@types/pg`, `jose`, `nodemailer`, `@types/nodemailer`, `pino`) in `package.json`, `packages/contracts/package.json`, `services/api-gateway/package.json`, `services/identity-service/package.json`, `services/records-service/package.json`, and `services/audit-service/package.json`
- [X] T002 [P] Configure strict TypeScript workspace compilation (`tsconfig.base.json`, per-workspace `tsconfig.json`) and Vitest multi-service test config in `vitest.config.ts`
- [X] T003 [P] Create multi-stage hardened non-root Dockerfiles and Nginx SPA/API proxy config in `services/api-gateway/Dockerfile`, `services/identity-service/Dockerfile`, `services/records-service/Dockerfile`, `services/audit-service/Dockerfile`, `infra/docker/Dockerfile.web`, and `infra/docker/nginx.conf`
- [X] T004 [P] Create local Docker Compose stack orchestrating web frontend, 4 microservices, 3 isolated PostgreSQL 16 databases (`identity-db`, `records-db`, `audit-db`), and Mailpit on segregated Docker networks in `infra/docker/docker-compose.yml` and `infra/docker/.env.example`
- [X] T005 [P] Create portable Kubernetes base manifests (Deployments with non-root `readOnlyRootFilesystem`, Services, zero-trust `NetworkPolicy`) and GCP GKE Autopilot Kustomize overlay (`northamerica-northeast1`, Cloud SQL private IP, Secret Manager CSI, Managed TLS Ingress) in `infra/k8s/base/kustomization.yaml`, `infra/k8s/base/namespace.yaml`, `infra/k8s/base/network-policies.yaml`, `infra/k8s/base/web.yaml`, `infra/k8s/base/api-gateway.yaml`, `infra/k8s/base/identity-service.yaml`, `infra/k8s/base/records-service.yaml`, `infra/k8s/base/audit-service.yaml`, `infra/k8s/overlays/gcp/kustomization.yaml`, `infra/k8s/overlays/gcp/ingress-gcp.yaml`, and `infra/k8s/overlays/gcp/secret-provider-class.yaml`
- [X] T006 [P] Verify workspace baseline via `npm run typecheck`, `npm audit --audit-level=moderate`, `docker compose -f infra/docker/docker-compose.yml config`, and `kubectl kustomize infra/k8s/overlays/gcp`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared allow-list contracts, RBAC matrix primitives, PII-redacted logging & JWT/crypto utilities, 3 strictly isolated private PostgreSQL schemas, and the resilient API Gateway core.

**⚠️ CRITICAL**: No user story implementation begins until this phase is complete.

- [X] T007 Create shared Service Canada EI domain schemas, 9-digit SIN detector, and `1.0.0` `PortableBackupEnvelope` contract in `packages/contracts/src/domain.ts` and `packages/contracts/src/backup.ts` (re-exported cleanly without duplicating v1 validation drift)
- [X] T008 [P] Implement RBAC role allow-list (`RoleName`), explicit endpoint permission policy table, and user/service JWT claim schemas in `packages/contracts/src/rbac.ts` per `specs/002-cloud-rbac-persistence/contracts/rbac-matrix.md`
- [X] T009 [P] Implement strict PII-free `SecurityAuditEvent` schema, SHA-256 canonical hash helper, redacting `pino` logger factory, correlation-ID middleware helper, and Ed25519 JWKS verifier in `packages/contracts/src/audit.ts` and `packages/contracts/src/security.ts` enforcing `SecurityAuditEvent.eventType`, `SecurityAuditEvent.actorId`, `SecurityAuditEvent.actorRole`, `SecurityAuditEvent.targetResource`, `SecurityAuditEvent.outcome`, `SecurityAuditEvent.reasonCode`, `SecurityAuditEvent.sourceService`, `SecurityAuditEvent.correlationId`, `SecurityAuditEvent.occurredAt`, `SecurityAuditEvent.prevHash`, and `SecurityAuditEvent.eventHash` per `specs/002-cloud-rbac-persistence/data-model.md`
- [X] T010 [P] Create private `identity_db` migration and parameterized `pg` repository bootstrap in `services/identity-service/migrations/001_init_identity.sql` and `services/identity-service/src/db.ts` defining canonical columns from `specs/002-cloud-rbac-persistence/data-model.md` for `UserAccount.id`, `UserAccount.email`, `UserAccount.emailVerified`, `UserAccount.passwordHash`, `UserAccount.googleSub`, `UserAccount.roles`, `UserAccount.status`, `UserAccount.tokenVersion`, `UserAccount.createdAt`, `UserAccount.updatedAt`, `ConsentRecord.id`, `ConsentRecord.userId`, `ConsentRecord.policyVersion`, `ConsentRecord.scope`, `ConsentRecord.grantedAt`, `AuthenticatedSession.id`, `AuthenticatedSession.userId`, `AuthenticatedSession.refreshTokenHash`, `AuthenticatedSession.expiresAt`, `AuthenticatedSession.revokedAt`, `AuthenticatedSession.createdAt`, `AuthToken.id`, `AuthToken.userId`, `AuthToken.purpose`, `AuthToken.tokenHash`, `AuthToken.expiresAt`, `AuthToken.consumedAt`, and `AuthToken.createdAt`
- [X] T011 [P] Create private `records_db` migration and parameterized `pg` repository bootstrap in `services/records-service/migrations/001_init_records.sql` and `services/records-service/src/db.ts` defining composite-PK `(owner_id, id)` `job_search_entries` columns from `specs/002-cloud-rbac-persistence/data-model.md` for `CloudJobSearchEntry.id`, `CloudJobSearchEntry.ownerId`, `CloudJobSearchEntry.activityDate`, `CloudJobSearchEntry.category`, `CloudJobSearchEntry.contactMethod`, `CloudJobSearchEntry.outcome`, `CloudJobSearchEntry.encryptedPayload`, `CloudJobSearchEntry.encryptionKeyVersion`, `CloudJobSearchEntry.createdAt`, and `CloudJobSearchEntry.updatedAt`
- [X] T012 [P] Create private `audit_db` append-only migration and parameterized `pg` repository bootstrap in `services/audit-service/migrations/001_init_audit.sql` and `services/audit-service/src/db.ts` defining `security_audit_events` columns from `specs/002-cloud-rbac-persistence/data-model.md` for `SecurityAuditEvent.seq`, `SecurityAuditEvent.id`, `SecurityAuditEvent.eventType`, `SecurityAuditEvent.actorId`, `SecurityAuditEvent.actorRole`, `SecurityAuditEvent.targetResource`, `SecurityAuditEvent.outcome`, `SecurityAuditEvent.reasonCode`, `SecurityAuditEvent.sourceService`, `SecurityAuditEvent.correlationId`, `SecurityAuditEvent.occurredAt`, `SecurityAuditEvent.prevHash`, and `SecurityAuditEvent.eventHash`
- [X] T013 [P] Implement AES-256-GCM versioned field encryption in `services/records-service/src/fieldCrypto.ts` (enforcing `CloudJobSearchEntry.encryptedPayload` and `CloudJobSearchEntry.encryptionKeyVersion` per `specs/002-cloud-rbac-persistence/data-model.md`) and `scrypt` password hashing, SHA-256 token hashing, and Ed25519 user/service JWT + JWKS generation in `services/identity-service/src/crypto.ts`
- [X] T014 Implement API Gateway core (`services/api-gateway/src/app.ts`, `services/api-gateway/src/authMiddleware.ts`, `services/api-gateway/src/proxy.ts`) with Helmet/CORS/rate-limiting, correlation IDs, central Ed25519 JWT/RBAC verification, timeouts, bounded retries, circuit breaker, fail-closed non-leaking errors, and `GET /api/v1/health`
- [X] T015 [P] Write foundational security unit tests covering `packages/contracts` schemas, AES-256-GCM encryption/tamper rejection, `scrypt` + Ed25519 JWT/JWKS signing/verification, and gateway circuit-breaker/non-leaking errors in `tests/unit/securityCrypto.test.ts`

**Checkpoint**: Shared contracts, 3 isolated private DB schemas, crypto primitives, and API Gateway foundation are verified.

---

## Phase 3: User Story 1 - Authenticated Cloud-Persisted EI Job Search Log (Priority: P1) 🎯 MVP

**Goal**: Enable claimants to register and sign in via Email+Password (with verification & reset), passwordless Magic Link, or optional Google OIDC, persist encrypted EI job search entries across devices with strict server-side SIN & allow-list validation, while keeping v1 zero-account local-first mode intact.

**Independent Test**: Register with email+password + explicit consent, verify email via Mailpit/token, log an entry on Browser A, sign in on Browser B to verify cross-device persistence, test single-use magic link & Google OIDC verified-email enforcement, confirm server rejects SIN patterns and unauthenticated calls closed, and confirm local-first mode works without signing in.

### Implementation & Verification for User Story 1

- [X] T016 [P] [US1] Implement pluggable SMTP mailer (`Mailpit` local / SMTP GCP) and Google OAuth2/OIDC PKCE + JWKS ID-token verifier (requiring `email_verified: true`) in `services/identity-service/src/mailer.ts` and `services/identity-service/src/googleOidc.ts`
- [X] T017 [US1] Implement authentication & session routes (`register`, `verify-email`, `login`, `password-reset/request`, `password-reset/confirm`, `magic-link/request`, `magic-link/verify`, `google/start`, `google/callback`, `refresh`, `/.well-known/jwks.json`) in `services/identity-service/src/routes/auth.ts` and `services/identity-service/src/app.ts` enforcing `UserAccount.id`, `UserAccount.email`, `UserAccount.emailVerified`, `UserAccount.passwordHash`, `UserAccount.googleSub`, `UserAccount.roles`, `UserAccount.status`, `UserAccount.tokenVersion`, `UserAccount.createdAt`, `UserAccount.updatedAt`, `AuthenticatedSession.id`, `AuthenticatedSession.userId`, `AuthenticatedSession.refreshTokenHash`, `AuthenticatedSession.expiresAt`, `AuthenticatedSession.revokedAt`, `AuthenticatedSession.createdAt`, `AuthToken.id`, `AuthToken.userId`, `AuthToken.purpose`, `AuthToken.tokenHash`, `AuthToken.expiresAt`, `AuthToken.consumedAt`, and `AuthToken.createdAt` per `specs/002-cloud-rbac-persistence/data-model.md` (depends on T016)
- [X] T018 [US1] Implement claimant-only cloud EI entry CRUD routes (`GET/POST /v1/entries`, `PUT/DELETE /v1/entries/:id`) with defense-in-depth JWT/RBAC verification, strict `owner_id = sub` partitioning, server-side allow-list & SIN rejection, pagination bounds (`limit <= 100`), and AES-256-GCM encryption in `services/records-service/src/routes/entries.ts` and `services/records-service/src/app.ts` enforcing `CloudJobSearchEntry.id`, `CloudJobSearchEntry.ownerId`, `CloudJobSearchEntry.activityDate`, `CloudJobSearchEntry.category`, `CloudJobSearchEntry.contactMethod`, `CloudJobSearchEntry.outcome`, `CloudJobSearchEntry.encryptedPayload`, `CloudJobSearchEntry.encryptionKeyVersion`, `CloudJobSearchEntry.createdAt`, and `CloudJobSearchEntry.updatedAt` per `specs/002-cloud-rbac-persistence/data-model.md`
- [X] T019 [US1] Wire `/api/v1/auth/*` and `/api/v1/entries*` proxy routes with rate limits and body caps in `services/api-gateway/src/routes.ts` per `specs/002-cloud-rbac-persistence/contracts/gateway-api.openapi.yaml` (depends on T017, T018)
- [X] T020 [P] [US1] Implement `CloudApiEntryStore` (`src/storage/cloudApiStore.ts`) and `AuthClient` (`src/storage/authClient.ts`) implementing the v1 `EntryStore` interface against `/api/v1/*` while retaining v1 `IndexedDbEntryStore` as default local-first mode
- [X] T021 [US1] Implement `AuthModal` (Email+Password signup/login/reset, Magic Link, optional Google Sign-In, unbundled consent checkbox) in `src/components/AuthModal.tsx` and wire opt-in Cloud Sync mode into `src/App.tsx` and `src/components/Layout.tsx` (depends on T020)
- [X] T022 [P] [US1] Write multi-service integration tests for US1 covering registration + consent, email verification, non-enumerating login failures, single-use magic link replay block, Google OIDC unverified-email block, encrypted cloud entry CRUD, and server-side SIN rejection in `tests/integration/cloudAuthAndEntries.test.ts`

**Checkpoint**: User Story 1 delivers authenticated multi-device cloud persistence alongside v1 local-first mode.

---

## Phase 4: User Story 2 - RBAC, Ownership Isolation & Security Audit Trail (Priority: P1)

**Goal**: Enforce defense-in-depth two-role RBAC (`claimant`, privacy-restricted `admin`), block cross-user IDOR/BOLA access and admin access to claimant job logs, enforce last-admin protection, and record tamper-evident SHA-256 hash-chained PII-free security audit events.

**Independent Test**: Attempt cross-user IDOR read/update/delete between Claimant A and Claimant B (denied + audited), attempt claimant access to `/api/v1/admin/*` (`403` + audited), attempt admin access to `/api/v1/entries` and `/api/v1/backup/*` (`403` + audited), attempt demoting last active admin (`409`), inspect audit log for zero PII, and verify SHA-256 hash-chain integrity and tamper detection.

### Implementation & Verification for User Story 2

- [X] T023 [P] [US2] Implement SHA-256 hash-chain builder/verifier (`services/audit-service/src/hashChain.ts`), zero-trust internal ingestion route (`POST /internal/v1/audit-events` in `services/audit-service/src/routes/internalEvents.ts`), and `admin`-only read/verify routes (`GET /v1/audit-events`, `GET /v1/audit-events/verify` in `services/audit-service/src/routes/adminAudit.ts` and `services/audit-service/src/app.ts`) enforcing `SecurityAuditEvent.seq`, `SecurityAuditEvent.id`, `SecurityAuditEvent.eventType`, `SecurityAuditEvent.actorId`, `SecurityAuditEvent.actorRole`, `SecurityAuditEvent.targetResource`, `SecurityAuditEvent.outcome`, `SecurityAuditEvent.reasonCode`, `SecurityAuditEvent.sourceService`, `SecurityAuditEvent.correlationId`, `SecurityAuditEvent.occurredAt`, `SecurityAuditEvent.prevHash`, and `SecurityAuditEvent.eventHash` per `specs/002-cloud-rbac-persistence/data-model.md`
- [X] T024 [P] [US2] Implement `admin`-only user role directory and role update routes (`GET /v1/admin/users`, `PUT /v1/admin/users/:userId/roles`) with atomic last-admin protection (`409 last_admin_protected`) and `UserAccount.tokenVersion` increment in `services/identity-service/src/routes/adminUsers.ts` per `specs/002-cloud-rbac-persistence/data-model.md`
- [X] T025 [US2] Integrate signed internal service-JWT audit-event emission across `services/api-gateway/src/authMiddleware.ts`, `services/identity-service/src/routes/auth.ts`, `services/identity-service/src/routes/adminUsers.ts`, and `services/records-service/src/routes/entries.ts`, and wire `/api/v1/admin/*` routes in `services/api-gateway/src/routes.ts` (depends on T023, T024)
- [X] T026 [US2] Implement privacy-restricted `AdminPanel` UI component (redacted user role manager, security audit log viewer, and hash-chain verification trigger visible only to `admin` role) in `src/components/AdminPanel.tsx` and wire into `src/App.tsx` (depends on T025)
- [X] T027 [P] [US2] Write RBAC & OpenAPI contract tests verifying every route against `specs/002-cloud-rbac-persistence/contracts/rbac-matrix.md` and `specs/002-cloud-rbac-persistence/contracts/gateway-api.openapi.yaml` (including admin `403` wall on `/api/v1/entries` and `/api/v1/backup/*`) in `tests/contract/rbacMatrix.contract.test.ts`
- [X] T028 [P] [US2] Write security integration tests covering cross-user IDOR/BOLA denials, privilege escalation blocks, last-admin lockout protection, zero-PII audit verification, and SHA-256 hash-chain tamper detection in `tests/integration/rbacAndAudit.test.ts`

**Checkpoint**: RBAC, ownership isolation, admin privacy wall, and tamper-evident security audit trail are independently verified.

---

## Phase 5: User Story 3 - Seamless Local-to-Cloud Migration & 6-Year Portable Ownership (Priority: P2)

**Goal**: Allow claimants to migrate v1 local entries or `1.0.0` portable backup files idempotently into their cloud account, generate MSCA-ready Audit Template PDFs/CSVs from cloud records, and export `1.0.0` backups for 6-year offline archiving.

**Independent Test**: Export a `1.0.0` backup from v1 local mode, sign in to cloud mode, import twice in Merge mode (confirming 0 duplicates on second import), reject oversized (>5 MB) and SIN-bearing backups without mutating data, generate an MSCA Audit PDF/CSV from cloud entries, and re-export an identical `1.0.0` portable backup.

### Implementation & Verification for User Story 3

- [X] T029 [US3] Implement claimant-only `1.0.0` portable backup export (`GET /v1/backup/export`) and strict atomic import (`POST /v1/backup/import`, 5 MB limit, server-side SIN scan, idempotent merge & replace) in `services/records-service/src/routes/backup.ts` enforcing `CloudBackupImportRequest.mode` and `CloudBackupImportRequest.backup` per `specs/002-cloud-rbac-persistence/data-model.md` and `specs/001-ei-job-search-log/contracts/portable-backup.schema.json`
- [X] T030 [US3] Wire `/api/v1/backup/export` and `/api/v1/backup/import` (5 MB body limit) in `services/api-gateway/src/routes.ts` and implement cloud import/export methods in `src/storage/cloudApiStore.ts` (depends on T029)
- [X] T031 [US3] Implement one-click "Migrate Local Entries to Cloud" workflow (reading v1 `IndexedDbEntryStore` and posting as a `1.0.0` merge import) while preserving Audit PDF/CSV export on cloud records in `src/components/AccountDrawer.tsx` and `src/App.tsx` (depends on T030)
- [X] T032 [P] [US3] Write integration tests covering v1-to-cloud `1.0.0` migration round-trip, idempotent repeated merge, replace mode, >5 MB (`413`) and SIN-bearing (`400`) backup rejection, and Audit PDF/CSV generation from cloud data in `tests/integration/cloudMigration.test.ts`

**Checkpoint**: Dual-mode v1 ↔ v2 portability and 6-year offline ownership are verified.

---

## Phase 6: User Story 4 - Privacy Controls, Explicit Consent & Full Account Deletion (Priority: P2)

**Goal**: Enforce unbundled explicit privacy consent before cloud storage, support single-session logout and "Sign out all devices", and allow permanent account & encrypted-record deletion across `identity-service` and `records-service`.

**Independent Test**: Verify signup blocks without explicit unchecked consent opt-in, verify "Sign out all devices" immediately invalidates sessions on a second browser, execute permanent account deletion with explicit confirmation, and verify 0 rows remain in `records_db` and `identity_db` while `audit_db` records only a redacted `account.deleted` event.

### Implementation & Verification for User Story 4

- [X] T033 [P] [US4] Implement explicit consent persistence and verification, account summary (`GET /v1/account`), and session revocation (`POST /v1/auth/logout`, `POST /v1/auth/logout-all`) in `services/identity-service/src/routes/account.ts` enforcing `ConsentRecord.id`, `ConsentRecord.userId`, `ConsentRecord.policyVersion`, `ConsentRecord.scope`, and `ConsentRecord.grantedAt` per `specs/002-cloud-rbac-persistence/data-model.md`
- [X] T034 [P] [US4] Implement zero-trust internal user records purge endpoint (`DELETE /internal/v1/users/:userId/records` requiring `scope: records:purge` service JWT from `identity-service`) in `services/records-service/src/routes/internalPurge.ts` per `specs/002-cloud-rbac-persistence/contracts/internal-services.openapi.yaml`
- [X] T035 [US4] Implement full account deletion orchestration (`DELETE /v1/account` invoking `records-service` internal purge, cascading `identity_db` deletion, enforcing last-admin protection, and emitting redacted `account.deleted` audit event) in `services/identity-service/src/routes/account.ts` and wire `/api/v1/account` and `/api/v1/auth/logout*` in `services/api-gateway/src/routes.ts` (depends on T033, T034)
- [X] T036 [US4] Complete `AccountDrawer` UI (privacy consent summary, Local vs. Cloud mode indicator, Sign Out / Sign Out All Devices, and Delete My Cloud Account & Data with 6-year backup reminder and `ConfirmDialog`) in `src/components/AccountDrawer.tsx` (depends on T035)
- [X] T037 [P] [US4] Write integration tests covering unbundled consent blocking, refresh-token rotation & reuse revocation, "Sign out all devices" immediate invalidation, permanent cross-service account + `records_db` purge (`0` rows remaining), and redacted `account.deleted` audit trail in `tests/integration/privacyAndDeletion.test.ts`

**Checkpoint**: All four user stories (auth, cloud persistence, RBAC/audit, dual-mode migration, privacy & deletion) are independently functional and verified.

---

## Phase 7: Polish, Documentation, E2E & Dual-Infra Verification

**Purpose**: Satisfy Constitution Principle VI (per-service READMEs, ADRs, deployment runbooks), verify zero PII leakage across logs/audit events, validate Docker Compose & GCP Kustomize manifests, and run full end-to-end tests.

- [X] T038 [P] Write per-service READMEs documenting bounded context, env configuration, local setup, and tests in `services/api-gateway/README.md`, `services/identity-service/README.md`, `services/records-service/README.md`, and `services/audit-service/README.md`
- [X] T039 [P] Write Architecture Decision Records (`docs/adr/0003-microservices-and-dual-local-gcp-infra.md`, `docs/adr/0004-ed25519-rbac-and-layered-encryption.md`) and operational deployment runbook (`docs/runbooks/local-and-gcp-deployment.md`) covering Docker Compose local deployment and GCP GKE Autopilot (`northamerica-northeast1`) + Cloud SQL + Secret Manager setup
- [X] T040 [P] Update root `README.md` with v2 microservice architecture overview, Docker Compose quickstart, GCP GKE Autopilot Kustomize deployment instructions, and links to OpenAPI & RBAC contracts
- [X] T041 Write Playwright E2E test covering v1 local-first regression plus v2 cloud signup/consent, login, local-to-cloud migration, RBAC admin isolation, and permanent account deletion in `tests/e2e/v2-cloud-rbac.spec.ts`
- [X] T042 Run security & infrastructure verification checks: confirm zero PII/tokens in `pino` logs and `audit_db` events, run `npm audit --audit-level=moderate`, validate `docker compose -f infra/docker/docker-compose.yml config`, and validate `kubectl kustomize infra/k8s/overlays/gcp`
- [X] T043 Run full verification pipeline (`npm run typecheck`, `npm run test`, `npm run build`, v1 + v2 integration & E2E tests) and validate all scenarios in `specs/002-cloud-rbac-persistence/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: Starts immediately (`T001` first; `T002`–`T006` parallelizable).
- **Phase 2 (Foundational)**: Depends on Phase 1 — **BLOCKS** all user story phases (`T007`–`T013` mostly parallel across services, then `T014` gateway core & `T015` foundational security tests).
- **Phase 3 (US1 - P1 MVP)**: Depends on Phase 2 (`T016` → `T017`, `T018` in parallel with `T017`, then `T019` gateway routing, `T020`–`T021` frontend cloud opt-in, `T022` integration tests).
- **Phase 4 (US2 - P1 RBAC & Audit)**: Depends on Phase 2 (`T023` audit-service and `T024` adminUsers can run in parallel with US1, then `T025` cross-service audit wiring, `T026` AdminPanel, `T027`–`T028` contract & security tests).
- **Phase 5 (US3 - P2 Migration & Portability)**: Depends on Phase 2 + US1 `records-service` (`T029` → `T030` → `T031`, `T032` tests).
- **Phase 6 (US4 - P2 Privacy & Deletion)**: Depends on Phase 2 + US1 `identity-service` (`T033` and `T034` parallel → `T035` deletion orchestration → `T036` AccountDrawer → `T037` tests).
- **Phase 7 (Polish)**: Depends on US1–US4 (`T038`–`T040` docs parallel, then `T041`–`T043` E2E, infra validation & final audit).

### Parallel Execution Examples

```bash
# Phase 1 parallel infra & Dockerfile wave (after T001):
Task: "T003 [P] Multi-stage Dockerfiles & Nginx config across services/ and infra/docker/"
Task: "T004 [P] Local Docker Compose stack in infra/docker/docker-compose.yml"
Task: "T005 [P] Kubernetes base & GCP GKE Autopilot Kustomize overlay in infra/k8s/"

# Phase 2 parallel private database migrations:
Task: "T010 [P] identity_db migration & pool in services/identity-service/"
Task: "T011 [P] records_db migration & pool in services/records-service/"
Task: "T012 [P] audit_db migration & pool in services/audit-service/"

# Phase 4 (US2) parallel RBAC & Audit services:
Task: "T023 [P] [US2] SHA-256 hash-chained audit-service in services/audit-service/"
Task: "T024 [P] [US2] Admin role management with last-admin guard in services/identity-service/src/routes/adminUsers.ts"
Task: "T027 [P] [US2] RBAC & OpenAPI contract tests in tests/contract/rbacMatrix.contract.test.ts"
```

---

## Implementation Strategy

### MVP First (US1 + US2 Core Security & Persistence)

1. Complete **Phase 1: Setup** (`T001`–`T006`) and **Phase 2: Foundational** (`T007`–`T015`).
2. Complete **Phase 3: User Story 1** (`T016`–`T022`) → **STOP and VALIDATE**: multi-method auth (email+password, magic link, Google OIDC), encrypted cloud EI records, and dual-mode v1 coexistence work end-to-end.
3. Complete **Phase 4: User Story 2** (`T023`–`T028`) → **STOP and VALIDATE**: two-role RBAC (`claimant`, privacy-restricted `admin`), IDOR blocks, last-admin protection, and SHA-256 hash-chained audit trail pass all security tests.

### Incremental Completion (Portability, Privacy & Dual-Infra Readiness)

4. Complete **Phase 5: User Story 3** (`T029`–`T032`) → adds `1.0.0` local-to-cloud migration and 6-year offline exports.
5. Complete **Phase 6: User Story 4** (`T033`–`T037`) → completes explicit consent, session revocation ("Sign out all devices"), and permanent cross-service account deletion.
6. Complete **Phase 7: Polish** (`T038`–`T043`) → completes per-service READMEs, ADRs, local/GCP deployment runbook, Docker Compose + GCP Kustomize validation, and full E2E verification.


---

## Phase 8: Convergence

- [X] T044 [CRITICAL] Fix microservice Dockerfiles (`services/{api-gateway,identity-service,records-service,audit-service}/Dockerfile`) and workspace TypeScript/ESM build pipeline so root build tooling is available (`tsc` / bundler), `@loghunt/contracts` resolves cleanly in Node 22 runtime, `migrations/` are copied into the builder stage for DB-backed services, and `docker compose -f infra/docker/docker-compose.yml build` succeeds end-to-end per Constitution IV, plan: multi-stage Dockerfiles, T003, T004 (contradicts)
- [X] T045 [CRITICAL] Fix `infra/docker/Dockerfile.web` so the static web image builds cleanly in Docker Compose without missing workspace manifests or test-only `tsconfig.json` includes per plan: Dockerfile.web, T003, T004 (partial)
- [X] T046 Wire signed Ed25519 internal service-JWT (`scope: audit:write`) audit event dispatch to `audit-service` in `services/api-gateway/src/server.ts` and `services/records-service/src/server.ts` (with signing key configuration in `infra/docker/docker-compose.yml` and K8s overlays) so production gateway/records denials, SIN rejections, and backup imports are persisted in `audit_db` per FR-009, Constitution V, US2/AC1, US2/AC2, T025 (partial)
- [X] T047 Add strict `Content-Security-Policy` and `Permissions-Policy` security headers to `infra/docker/nginx.conf` compatible with the Vite SPA, jsPDF blob downloads, and `/api/v1/` proxy per FR-020, Constitution I, plan: infra/docker/nginx.conf, T003 (partial)
- [X] T048 Update the unbundled consent checkbox notice in `src/components/AuthModal.tsx` to explicitly disclose Canadian storage location (`northamerica-northeast1`, Montreal), 6-year EI retention expectations, and zero third-party sharing or telemetry per FR-017, US4/AC1, T021 (partial)
- [X] T049 Reconcile service READMEs (`services/*/README.md`), `docs/adr/0003-microservices-and-dual-local-gcp-infra.md`, `docs/adr/0004-ed25519-rbac-and-layered-encryption.md`, `docs/runbooks/local-and-gcp-deployment.md`, and root `README.md` to match the implemented `scrypt` password hashing and exact runtime environment variable names (`JWKS_URL`, `ED25519_PRIVATE_KEY_PEM`, `RECORDS_ENCRYPTION_KEY_HEX`, `RECORDS_ENCRYPTION_KEY_VERSION`) per Constitution VI, T038, T039, T040 (contradicts)
- [X] T050 Update save-failure error feedback in `src/components/EntryForm.tsx` and `src/App.tsx` to be mode-aware during cloud network outages while preserving unsaved form text per spec: Edge Case (Network loss during cloud session) (partial)


---

## Phase 9: Convergence

- [X] T051 [CRITICAL] Add PostgreSQL TLS/Cloud SQL SSL handling (`DB_SSL_CA_PEM` / `DB_SSL_REJECT_UNAUTHORIZED` or `uselibpqcompat=true` support) in `services/identity-service/src/server.ts`, `services/records-service/src/server.ts`, and `services/audit-service/src/server.ts` (plus `docs/runbooks/gcp-gcloud-deployment.md`) so `pg` v8.14+ connects reliably to Cloud SQL Private IP with TLS per FR-010, FR-016, plan: Storage / Cloud SQL (partial)
- [X] T052 [CRITICAL] Add authenticated SMTP config (`SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`) and graceful no-SMTP deployment handling (`MAILER_MODE=disabled` / `EMAIL_VERIFICATION_REQUIRED=false`, returning `503 email_not_configured` instead of `500` when magic-link or password-reset requires unconfigured SMTP) in `services/identity-service/src/mailer.ts`, `services/identity-service/src/server.ts`, and `services/identity-service/src/routes/auth.ts` per FR-001, FR-003, FR-020, T016, T017 (partial)
- [X] T053 Update `src/components/AuthModal.tsx` and `src/storage/authClient.ts` to handle `{ accepted: true }` (and optional `autoVerified`) auth responses without reading `undefined` `res.message`, and surface clear user feedback when SMTP email delivery is unavailable per US1/AC2, T021 (partial)
