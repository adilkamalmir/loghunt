# LogHunt Records Service (`records-service`)

## Bounded Context
Owns encrypted cloud EI job search entries (`CloudJobSearchEntry`) and `1.0.0` portable backup export/import in its isolated `records_db` PostgreSQL database. Enforces defense-in-depth JWT/RBAC verification (`claimant` only; `403` for `admin`) and strict `owner_id = sub` row ownership isolation.

## Security Invariants
- Application-layer AES-256-GCM field encryption (`FieldCipher`) for `organization`, `position`, `contactMethodDetail`, `contactInfo`, `jobUrl`, and `notes` using versioned keys (`encryption_key_version`).
- Server-side allow-list validation (`entryPayloadSchema.strict()`) and Social Insurance Number (SIN) pattern rejection (`400 validation_error` + `sin_rejected` audit event).
- Strict `owner_id = sub` query partitioning on all `GET`, `PUT`, `DELETE`, and backup endpoints (blocks IDOR/BOLA).
- Idempotent `1.0.0` portable backup merge/replace import (`POST /v1/backup/import`) capped at 5 MB with atomic SIN scan.
- Zero-trust internal purge endpoint (`DELETE /internal/v1/users/:userId/records`) requiring a signed `records:purge` service JWT from `identity-service`.

## Environment Variables
| Variable | Purpose |
|---|---|
| `PORT` | HTTP listen port (`3002`) |
| `DATABASE_URL` | Isolated `records_db` PostgreSQL connection string |
| `FIELD_ENCRYPTION_KEYS_JSON` | Versioned 32-byte AES-256-GCM keyring (`{"v1":"<base64>"}`) |
| `FIELD_ENCRYPTION_ACTIVE_KEY_VERSION` | Active encryption key version (`v1`) |
| `IDENTITY_JWKS_URL` | Ed25519 JWKS endpoint |
| `AUDIT_SERVICE_URL` | Internal `audit-service` URL |

## Verification & Tests
- `npm run typecheck`
- `npm run test` (`tests/integration/cloudAuthAndEntries.test.ts`, `tests/integration/cloudMigration.test.ts`, `tests/integration/rbacAndAudit.test.ts`)
