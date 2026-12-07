# LogHunt Records Service (`records-service`)

## Bounded Context
Owns encrypted cloud EI job search entries (`CloudJobSearchEntry`) and `1.0.0` portable backup export/import in its isolated `records_db` PostgreSQL database. Enforces defense-in-depth JWT/RBAC verification (`claimant` only; `403` for `admin`) and strict `owner_id = sub` row ownership isolation.

## Security Invariants
- Application-layer AES-256-GCM field encryption (`FieldCipher`) for `organization`, `position`, `contactMethodDetail`, `contactInfo`, `jobUrl`, and `notes` using versioned keys (`encryption_key_version`).
- Server-side allow-list validation (`entryPayloadSchema.strict()`) and Social Insurance Number (SIN) pattern rejection (`400 validation_error` + `sin_rejected` audit event).
- Strict `owner_id = sub` query partitioning on all `GET`, `PUT`, `DELETE`, and backup endpoints (blocks IDOR/BOLA).
- Idempotent `1.0.0` portable backup merge/replace import (`POST /v1/backup/import`) capped at 5 MB with atomic SIN scan.
- Zero-trust internal purge endpoint (`DELETE /internal/v1/users/:userId/records`) requiring a signed `records:purge` service JWT from `identity-service`.
- Inbound email confirmation extraction (`POST /internal/v1/inbound-email`) and encrypted `StagedEmailDraft` review/confirm/dismiss routes (`/v1/email-drafts*`) with 9-digit SIN redaction, 50-draft cap, 30-day TTL, and zero raw email persistence.

## Environment Variables
| Variable | Purpose |
|---|---|
| `PORT` | HTTP listen port (`3002`) |
| `DATABASE_URL` | Isolated `records_db` PostgreSQL connection string |
| `RECORDS_ENCRYPTION_KEY_HEX` | 32-byte (64 hex chars) AES-256-GCM field encryption key |
| `RECORDS_ENCRYPTION_KEY_VERSION` | Active encryption key version (`v1`) |
| `JWKS_URL` | Ed25519 JWKS endpoint |
| `AUDIT_SERVICE_URL` | Internal `audit-service` URL |
| `ED25519_PRIVATE_KEY_PEM` | Ed25519 key for internal `audit:write` service tokens |
| `INBOUND_EMAIL_WEBHOOK_SECRET` | Shared secret authenticating `POST /internal/v1/inbound-email` calls |

## Verification & Tests
- `npm run typecheck`
- `npm run test` (`tests/integration/cloudAuthAndEntries.test.ts`, `tests/integration/cloudMigration.test.ts`, `tests/integration/rbacAndAudit.test.ts`)
