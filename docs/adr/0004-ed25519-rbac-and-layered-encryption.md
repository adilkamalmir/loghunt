# ADR 0004: Ed25519 Asymmetric RBAC, Privacy-Restricted Admin, and Layered Field Encryption

- **Status**: Accepted
- **Date**: 2026-12-06
- **Context**: Cloud-persisted EI job search records contain sensitive personal employment history. Administrative accounts must manage roles and inspect security audit logs without ever being able to read claimant job search records, and compromised DB snapshots must not expose plaintext activity details.

## Decision
1. **Ed25519 Asymmetric JWTs + JWKS**:
   - `identity-service` signs short-lived (15 min) access tokens and internal service tokens (`audit:write`, `records:purge`) with Ed25519 (`EdDSA`) and publishes public keys at `/.well-known/jwks.json`.
   - `api-gateway`, `records-service`, and `audit-service` verify tokens locally via JWKS without sharing symmetric signing secrets.
   - Refresh tokens are opaque high-entropy tokens stored as SHA-256 hashes in `identity_db` and delivered strictly via `HttpOnly; SameSite=Lax` cookies; access tokens remain in browser memory only.
2. **Defense-in-Depth Privacy-Restricted RBAC**:
   - Two allow-listed roles: `claimant` and `admin`.
   - Both `api-gateway` and downstream services enforce `hasPermission(roles, permission)`.
   - `admin` is explicitly `403` blocked from `/api/v1/entries*` and `/api/v1/backup/*`, and `GET /api/v1/admin/users` returns redacted user IDs/roles/statuses without email addresses.
   - Last active `admin` is protected (`409 last_admin_protected`) against demotion or self-deletion.
3. **Application-Layer AES-256-GCM Field Encryption**:
   - `records-service` encrypts `organization`, `position`, `contactMethodDetail`, `contactInfo`, `jobUrl`, and `notes` using AES-256-GCM with random 96-bit IVs and versioned key IDs (`encryption_key_version`), enabling zero-downtime key rotation on top of PostgreSQL/Cloud SQL disk encryption.
4. **Tamper-Evident SHA-256 Hash-Chained Audit Log**:
   - `audit-service` chains every PII-free `SecurityAuditEvent` via `prev_hash` -> `event_hash` from `GENESIS_AUDIT_HASH`.

## Consequences
- **Positive**: Compromise of `records_db` alone yields only ciphertext; compromise of an `admin` account cannot exfiltrate claimant job logs or emails; any audit row tampering breaks the SHA-256 chain verification (`GET /api/v1/admin/audit-events/verify`).
- **Trade-off**: Server-side full-text search across encrypted fields is not supported (filtering/sorting uses indexed non-sensitive metadata `activityDate`, `category`, `contactMethod`, `outcome`, or client-side filtering on decrypted records).
