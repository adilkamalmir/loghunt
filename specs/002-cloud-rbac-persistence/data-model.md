# Data Model: Secure Cloud-Persisted EI Records with RBAC

**Feature**: `002-cloud-rbac-persistence` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

Each microservice owns an isolated PostgreSQL 16 database (`identity_db`, `records_db`, `audit_db`). Cross-service database queries are strictly prohibited (Constitution Principle IV).

---

## Enumerations (Allow-Listed Values)

### `RoleName`
- `claimant` — Default role for registered accounts; full CRUD/import/export on **own** EI job search records only.
- `admin` — Privacy-restricted platform administrator; manage role assignments, view non-PII system health, and inspect redacted security audit events. **Zero access** to claimant job-search entries.

### `AccountStatus`
- `pending_verification` — Registered via email+password; email not yet verified.
- `active` — Verified and permitted to authenticate.
- `disabled` — Suspended by admin; all sessions revoked and access denied closed.

### `AuthTokenPurpose`
- `email_verification` (24-hour TTL, single-use)
- `password_reset` (30-minute TTL, single-use)
- `magic_link` (15-minute TTL, single-use)

### `AuditEventType`
- `auth.login.succeeded`, `auth.login.failed`, `auth.magic_link.requested`, `auth.magic_link.consumed`, `auth.oauth.failed`
- `session.revoked`, `session.revoked_all`
- `rbac.access.denied`, `rbac.role.changed`
- `account.registered`, `account.consent.granted`, `account.status.changed`, `account.deleted`
- `records.backup.imported`, `records.purged`

---

## Service 1 Private Database: `identity_db` (`services/identity-service`)

### 1. `UserAccount` (`users` table)
| Field | Type | Required | Constraints & Rules |
|-------|------|----------|---------------------|
| `id` | `UUID` (v4) | Yes | Primary key, immutable subject ID (`sub`) |
| `email` | `VARCHAR(254)` | Yes | Lowercased, trimmed, RFC-valid email, unique index, SIN check enforced |
| `emailVerified` | `BOOLEAN` | Yes | Default `false`; must be `true` before cloud login or Google account linking |
| `passwordHash` | `TEXT \| NULL` | No | `scrypt` salted hash (`null` for passwordless/Google-only accounts) |
| `googleSub` | `VARCHAR(255) \| NULL` | No | Unique nullable Google OIDC subject ID |
| `roles` | `RoleName[]` | Yes | Non-empty allow-listed subset of `["claimant", "admin"]`; defaults to `["claimant"]` |
| `status` | `AccountStatus` | Yes | Allow-listed `AccountStatus`; transitions checked against last-admin guard |
| `tokenVersion` | `INTEGER` | Yes | Starts at `1`; incremented on password reset, role change, disable, or "Sign out all devices" |
| `createdAt` | `TIMESTAMPTZ` | Yes | Immutable UTC timestamp |
| `updatedAt` | `TIMESTAMPTZ` | Yes | Updated on mutation (`>= createdAt`) |

### 2. `ConsentRecord` (`consent_records` table)
| Field | Type | Required | Constraints & Rules |
|-------|------|----------|---------------------|
| `id` | `UUID` (v4) | Yes | Primary key |
| `userId` | `UUID` | Yes | Foreign key → `users.id` (`ON DELETE CASCADE`) |
| `policyVersion` | `VARCHAR(32)` | Yes | Exact active consent policy version (e.g., `"2026-12-v1"`) |
| `scope` | `VARCHAR(64)` | Yes | Allow-listed: `"cloud_ei_storage"` |
| `grantedAt` | `TIMESTAMPTZ` | Yes | Explicit opt-in UTC timestamp (never pre-checked) |

### 3. `AuthenticatedSession` (`sessions` table)
| Field | Type | Required | Constraints & Rules |
|-------|------|----------|---------------------|
| `id` | `UUID` (v4) | Yes | Primary key (`sid` in JWT) |
| `userId` | `UUID` | Yes | Foreign key → `users.id` (`ON DELETE CASCADE`) |
| `refreshTokenHash` | `CHAR(64)` | Yes | Unique SHA-256 hex digest of opaque refresh token (raw token never stored) |
| `expiresAt` | `TIMESTAMPTZ` | Yes | Sliding/absolute expiry (max 7 days) |
| `revokedAt` | `TIMESTAMPTZ \| NULL` | No | Non-null once revoked or rotated; reuse of rotated token revokes entire session family |
| `createdAt` | `TIMESTAMPTZ` | Yes | UTC timestamp |

### 4. `AuthToken` (`auth_tokens` table)
| Field | Type | Required | Constraints & Rules |
|-------|------|----------|---------------------|
| `id` | `UUID` (v4) | Yes | Primary key |
| `userId` | `UUID` | Yes | Foreign key → `users.id` (`ON DELETE CASCADE`) |
| `purpose` | `AuthTokenPurpose` | Yes | Allow-listed purpose |
| `tokenHash` | `CHAR(64)` | Yes | Unique SHA-256 hex digest of single-use random token |
| `expiresAt` | `TIMESTAMPTZ` | Yes | Bounded TTL by purpose (`15m` magic link, `30m` reset, `24h` verification) |
| `consumedAt` | `TIMESTAMPTZ \| NULL` | No | Set atomically on first use (`WHERE consumed_at IS NULL`) |
| `createdAt` | `TIMESTAMPTZ` | Yes | UTC timestamp |

---

## Service 2 Private Database: `records_db` (`services/records-service`)

### 5. `CloudJobSearchEntry` (`job_search_entries` table)
Preserves 1:1 semantic parity with `JobSearchEntry` in `specs/001-ei-job-search-log/data-model.md` while adding strict `ownerId` partitioning and application-level AES-256-GCM encryption for sensitive text fields.

| Field | Type | Required | Constraints & Rules |
|-------|------|----------|---------------------|
| `id` | `UUID` (v4) | Yes | Composite primary key `(owner_id, id)` so one user cannot collide with or probe another user's entry UUID |
| `ownerId` | `UUID` | Yes | Authenticated `claimant` subject ID (`sub`), immutable, indexed (`idx_entries_owner_date`) |
| `activityDate` | `CHAR(10)` (`YYYY-MM-DD`) | Yes | Valid calendar date, `>= 2000-01-01`, `<= current date` |
| `category` | `ActivityCategory` | Yes | Allow-listed Service Canada category (8 values from v1) |
| `contactMethod` | `ContactMethod` | Yes | Allow-listed method (9 values from v1) |
| `outcome` | `ActivityOutcome` | Yes | Allow-listed outcome (8 values from v1) |
| `encryptedPayload` | `TEXT` | Yes | AES-256-GCM ciphertext (`v1:<iv_b64>:<tag_b64>:<ct_b64>`) encrypting JSON of `{ organization, position, contactMethodDetail, contactInfo, jobUrl, notes }` — validated against v1 max lengths, conditional employer/other rules, `http`/`https`-only `jobUrl`, and 9-digit SIN rejection **before** encryption |
| `encryptionKeyVersion` | `VARCHAR(32)` | Yes | Active key identifier (supports key rotation) |
| `createdAt` | `TIMESTAMPTZ` | Yes | Immutable UTC timestamp |
| `updatedAt` | `TIMESTAMPTZ` | Yes | UTC timestamp (`>= createdAt`) |

### 6. `CloudBackupImportRequest` (API Request Body)
Reuses the exact `PortableBackupEnvelope` (`1.0.0`) schema from `specs/001-ei-job-search-log/contracts/portable-backup.schema.json`:
- `mode`: `"merge" | "replace"` (allow-listed, required)
- `backup`: `PortableBackupEnvelope` (`app: "loghunt"`, `schemaVersion: "1.0.0"`, `exportedAt`, `entries` max `10000`, raw HTTP body `<= 5 MB`, unique `id`s, SIN scan enforced server-side)

---

## Service 3 Private Database: `audit_db` (`services/audit-service`)

### 7. `SecurityAuditEvent` (`security_audit_events` table — append-only)
Strictly prohibited from containing PII, email addresses, tokens, passwords, or job-search entry payloads (`FR-009`, `FR-018`).

| Field | Type | Required | Constraints & Rules |
|-------|------|----------|---------------------|
| `seq` | `BIGSERIAL` | Yes | Monotonic sequence number for hash-chain ordering |
| `id` | `UUID` (v4) | Yes | Unique event identifier |
| `eventType` | `AuditEventType` | Yes | Allow-listed event type |
| `actorId` | `VARCHAR(64)` | Yes | UUID subject ID, `"anonymous"`, or service ID (never email or name) |
| `actorRole` | `VARCHAR(32)` | Yes | `"anonymous" | "claimant" | "admin" | "service"` |
| `targetResource` | `VARCHAR(128)` | Yes | Opaque resource type + ID (e.g., `"entry:<uuid>"`, `"user:<uuid>"`, `"admin:audit"`) |
| `outcome` | `"allow" \| "deny"` | Yes | Explicit authorization/action decision |
| `reasonCode` | `VARCHAR(64)` | Yes | Allow-listed short code (e.g., `"ok"`, `"invalid_credentials"`, `"forbidden_role"`, `"ownership_mismatch"`, `"rate_limited"`, `"sin_rejected"`) |
| `sourceService` | `VARCHAR(32)` | Yes | `"api-gateway" | "identity-service" | "records-service" | "audit-service"` |
| `correlationId` | `UUID` | Yes | Request correlation ID for tracing |
| `occurredAt` | `TIMESTAMPTZ` | Yes | UTC timestamp |
| `prevHash` | `CHAR(64)` | Yes | SHA-256 hex digest of previous event (`"0".repeat(64)` for genesis event) |
| `eventHash` | `CHAR(64)` | Yes | SHA-256 hex digest over canonical serialization of `(seq, id, eventType, actorId, actorRole, targetResource, outcome, reasonCode, sourceService, correlationId, occurredAt, prevHash)` |

---

## Key State Transitions

1. **Account & Consent Lifecycle**:
   - Email+Password signup → `pending_verification` → verify email token → `active` (requires explicit `ConsentRecord` on signup before activation).
   - Magic Link / Google OIDC (first time) → explicit unbundled consent screen → `active` with `emailVerified = true` and `ConsentRecord` stored.
   - Admin disable → `disabled`, `tokenVersion += 1`, all active `sessions` revoked, blocked if user is the last active `admin` (`FR-008`).
   - User permanent deletion → `records-service` purges all `(owner_id = userId)` rows via signed internal call → `identity-service` deletes `users` row (cascading `sessions`, `consent_records`, `auth_tokens`) → `audit-service` records redacted `account.deleted` event (`FR-019`).
2. **RBAC Role Mutation**:
   - Updating a user's `roles` runs in a serializable/locked transaction checking `COUNT(*) WHERE 'admin' = ANY(roles) AND status = 'active'`; removing `'admin'` when count would drop to `0` fails closed with `409 Conflict` (`last_admin_protected`).
   - Successful role change increments `tokenVersion` and emits `rbac.role.changed` audit event so new permissions take effect immediately.
