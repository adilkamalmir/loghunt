# Technical Research: Secure Cloud-Persisted EI Records with RBAC

**Feature**: `002-cloud-rbac-persistence` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

All architectural, security, microservice, and dual-environment (Local Docker Compose + GCP) decisions are documented below, aligned with [LogHunt Constitution v1.1.0](../../.specify/memory/constitution.md).

## 1. Microservice Decomposition & Bounded Contexts

- **Decision**: Decompose backend capabilities into **4 independently deployable microservices** plus one narrowly scoped shared contract package (`packages/contracts`):
  1. `services/api-gateway` — Stateless edge BFF / Policy Enforcement Point (rate limiting, security headers, correlation IDs, central JWT/RBAC verification, resilient proxying with timeouts/bounded retries/circuit breakers).
  2. `services/identity-service` — User accounts, multi-method authentication (email+password, passwordless magic link, Google OIDC), explicit privacy consent, revocable sessions, Ed25519 JWT issuance + JWKS, RBAC role management, and account deletion orchestration. Owns `identity_db`.
  3. `services/records-service` — Cloud-persisted EI job search entries, defense-in-depth JWT/RBAC + `owner_id` enforcement, server-side allow-list & SIN validation, AES-256-GCM field encryption, and `1.0.0` portable backup import/export. Owns `records_db`.
  4. `services/audit-service` — Append-only, SHA-256 hash-chained, PII-redacted security audit log ingestion (internal service-auth) and `admin`-only query + chain-integrity verification. Owns `audit_db`.
- **Rationale**: Satisfies Constitution Principle IV (clear business domains, private data stores, zero cross-service DB access, isolated security blast radii) while keeping service count lean enough for a free open-source public utility. Separating `records-service` from `identity-service` and `audit-service` structurally enforces the privacy wall preventing `admin` roles from ever accessing claimant job-search entries (`FR-007`).
- **Alternatives considered**:
  - *Modular monolith*: Violates Constitution Principle IV and the user's explicit microservice requirement.
  - *6+ fine-grained services (separate auth, consent, export, notification services)*: Unnecessary operational complexity and latency overhead for v2 scope.

## 2. Backend Runtime, Framework & Zero-Native-Dependency Crypto

- **Decision**: **Node.js 22+ / TypeScript 5 (strict) + Fastify 5 + `pg` (parameterized SQL) + Zod + `jose` + `node:crypto`**.
- **Rationale**:
  - Shares Zod allow-list schemas, Service Canada enums, 9-digit SIN detector, and `1.0.0` portable backup schema directly with the existing React web client via `packages/contracts`, eliminating client/server validation drift.
  - Fastify 5 provides minimal dependencies, strict schema/content-type handling, `pino` structured JSON logging with path-based PII redaction, and fast in-process `app.inject()` security/RBAC/IDOR testing in Vitest.
  - Using Node's built-in `crypto.scrypt` (memory-hard password hashing), `AES-256-GCM` (field encryption), `SHA-256` (magic-link/refresh-token hashing and audit hash chain), and pure-JS `jose` (Ed25519 JWT signing, JWKS verification, Google OIDC verification) avoids native C++ build dependencies and keeps Alpine/Distroless Docker images minimal and clean under `npm audit`.
- **Alternatives considered**:
  - *Go / Python FastAPI*: Strong backend runtimes, but duplicate Zod/TypeScript validation schemas and SIN rules across two languages.
  - *Express*: Lacks built-in structured redacting logger (`pino`), strict lifecycle hooks, and async error safety out of the box.

## 3. Data Persistence, Isolation & Layered Encryption

- **Decision**: **PostgreSQL 16** with **strict per-service database isolation** (`identity_db`, `records_db`, `audit_db` — separate PostgreSQL instances in Docker Compose; separate databases + least-privilege per-service DB roles on GCP Cloud SQL in `northamerica-northeast1` Montreal). Sensitive claimant fields in `records_db` (`organization`, `position`, `contact_info`, `job_url`, `notes`) are additionally **envelope-encrypted at the application layer with AES-256-GCM** using versioned keys from GCP Secret Manager (or local env in dev), while keeping `id`, `owner_id`, `activity_date`, `category`, `contact_method`, `outcome`, and timestamps queryable/indexable without exposing employer names or notes in plaintext.
- **Rationale**: Enforces Constitution Principles II & IV: zero cross-service DB coupling, TLS connections in transit, disk encryption + application-layer field encryption at rest, parameterized SQL queries preventing SQL injection, and strict `WHERE owner_id = $1` tenant partitioning on every query.
- **Alternatives considered**:
  - *Firestore / NoSQL*: Ties local development to GCP emulators and makes relational uniqueness constraints (verified email uniqueness, last-admin atomic check, transactional backup replace) harder to port between Docker Compose and GCP.
  - *Shared single database with shared user*: Violates Constitution Principle IV ("direct cross-service database access is strictly prohibited").

## 4. Authentication, Sessions, Magic Links & Google OIDC (`FR-001` – `FR-003`)

- **Decision**:
  - **Access Tokens**: Short-lived (10 min) asymmetric **Ed25519 (EdDSA) JWTs** signed by `identity-service`, carrying `sub`, `roles`, `sid`, `ver` (session/revocation version), `iss`, `aud`, `exp`, `jti`. Verified centrally by `api-gateway` AND re-verified by every downstream service via `identity-service` `/.well-known/jwks.json` (plus fast revocation check on sensitive endpoints).
  - **Refresh Sessions**: Opaque 256-bit cryptographically random tokens stored as **SHA-256 hashes** in `identity_db.sessions`, delivered via `HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth` cookies with refresh-token rotation and reuse detection. Supports single-session logout and "Sign out all devices".
  - **Email + Password**: `crypto.scrypt` salted hashes, required single-use email verification token (24h TTL), secure single-use password reset token (30m TTL), non-enumerating auth/reset responses.
  - **Passwordless Magic Link**: Single-use 256-bit random token (hashed with SHA-256 in `identity_db.auth_tokens`, 15m TTL, atomic single-use consumption). Sent via pluggable SMTP adapter (**Mailpit** in local Docker Compose; GCP-configured transactional SMTP/API in production).
  - **Optional Google Sign-In**: OAuth2/OIDC Authorization Code flow with PKCE (`S256`) and `state` CSRF cookie; verifies Google ID token signature via Google JWKS and requires `email_verified === true` before linking to or creating a unified `UserAccount`.
  - **Zero-Trust Internal Service Auth**: Inter-service calls (`identity-service` → `records-service` purge; all services → `audit-service` event append) carry short-lived (60s) Ed25519 service JWTs with `aud` set to the target service and explicit `scope` claims.
- **Rationale**: Satisfies `FR-001`–`FR-003`, Constitution Principle V (defense-in-depth authentication & RBAC), and Zero-Trust Internal Networking without sharing symmetric signing secrets across services.
- **Alternatives considered**:
  - *Firebase Auth / Identity Platform only*: Locks local offline Docker Compose development to external GCP APIs and limits custom privacy-restricted RBAC/audit-chain control.
  - *Shared HMAC-SHA256 secret across all microservices*: Weakens blast-radius isolation because any compromised downstream service could forge tokens for any user/role.

## 5. Dual-Target Infrastructure: Local Docker Compose + GCP Kubernetes (GKE Autopilot)

- **Decision**: Provide **both** first-class deployment targets from the exact same multi-stage hardened container images:
  1. **Local Deployment (`infra/docker/docker-compose.yml`)**: Runs the static web frontend (Nginx), all 4 microservices, 3 isolated PostgreSQL 16 containers (`identity-db`, `records-db`, `audit-db`), and `mailpit` (local email testing inbox) on segregated internal Docker networks (`edge-net`, `internal-net`, per-service DB networks).
  2. **GCP Production Deployment (`infra/k8s/base` + `infra/k8s/overlays/gcp` via Kustomize)** targeting **GKE Autopilot in `northamerica-northeast1` (Montreal, Quebec, Canada)** paired with **Cloud SQL for PostgreSQL 16 (private IP, `northamerica-northeast1`)**, **GCP Secret Manager** (via Secret Store CSI / Workload Identity), and **GCP Managed TLS Ingress + Cloud Armor WAF**.
- **Rationale**:
  - Directly fulfills the user's local-or-GCP deployment requirement using industry-standard containers and declarative Kustomize overlays (verifiable locally via `kubectl kustomize` without live GCP credentials!).
  - GKE Autopilot enforces Kubernetes `NetworkPolicy` (zero-trust pod-to-pod allow-listing), non-root `readOnlyRootFilesystem: true` containers, dropped Linux capabilities, and regional Canadian data residency (`northamerica-northeast1` inside Quebec, simplifying PIPEDA & Quebec Law 25 Section 17 compliance).
- **Alternatives considered**:
  - *Cloud Run*: Viable low-idle-cost GCP alternative using the exact same Dockerfiles, but lacks portable Kubernetes `NetworkPolicy` manifests for cluster-level zero-trust parity; documented in ADR as an optional future deployment overlay if scale-to-zero cost optimization is prioritized.
  - *Docker Compose on a raw GCE VM*: Lacks managed TLS ingress, automated secret rotation, rolling zero-downtime updates, and pod-level zero-trust network policies.

## 6. Dual-Mode Frontend Integration (`src/storage/cloudApiStore.ts`)

- **Decision**: Retain v1 `IndexedDbEntryStore` as the default zero-account local-first experience (`FR-004`) and add `CloudApiEntryStore` implementing the existing `EntryStore` interface (`src/storage/entryStore.ts`), backed by `/api/v1/entries` and `/api/v1/backup`. Existing client-side Audit PDF and CSV exporters (`auditPdf.ts`, `auditCsv.ts`) operate unchanged on entries returned by whichever store is active.
- **Rationale**: Zero regression for v1 local-first users, 100% compatibility with the `1.0.0` portable backup schema, and minimal UI surface changes for cloud opt-in, local-to-cloud migration, and the privacy-restricted Admin Console.
