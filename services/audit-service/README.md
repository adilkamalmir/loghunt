# LogHunt Audit Service (`audit-service`)

## Bounded Context
Owns the append-only, tamper-evident, PII-free `SecurityAuditEvent` ledger in its isolated `audit_db` PostgreSQL database. Accepts events strictly from authenticated internal microservices via `POST /internal/v1/audit-events` (`scope: audit:write`) and exposes read + hash-chain integrity verification (`GET /v1/audit-events`, `GET /v1/audit-events/verify`) exclusively to the `admin` role.

## Security Invariants
- Every event is linked via `prev_hash` -> `event_hash` (`SHA-256` over canonical sequence, actor ID, role, target resource, outcome, reason code, source service, correlation ID, timestamp, and previous hash) starting from `GENESIS_AUDIT_HASH`.
- Strictly PII-free schema: rejects/never stores email addresses, passwords, tokens, IP addresses, or job search entry payloads.
- Database trigger / append-only semantics prevent mutation; `GET /v1/audit-events/verify` recomputes the entire chain and reports `{ valid, checkedCount, brokenAtSeq }`.

## Environment Variables
| Variable | Purpose |
|---|---|
| `PORT` | HTTP listen port (`3003`) |
| `DATABASE_URL` | Isolated `audit_db` PostgreSQL connection string |
| `IDENTITY_JWKS_URL` | Ed25519 JWKS endpoint for user & internal service JWTs |

## Verification & Tests
- `npm run typecheck`
- `npm run test` (`tests/integration/rbacAndAudit.test.ts`, `tests/contract/rbacMatrix.contract.test.ts`)
