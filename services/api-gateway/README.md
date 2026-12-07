# LogHunt API Gateway (`api-gateway`)

## Bounded Context
Public ingress edge for LogHunt v2 Cloud Sync APIs (`/api/v1/*`). Enforces TLS termination (via Nginx / Ingress), security headers (`@fastify/helmet`), CORS, request body caps (default 1 MB, 5 MB for `/api/v1/backup/import`), tiered rate limiting, correlation-ID propagation (`X-Correlation-Id`), Ed25519 JWKS JWT verification, coarse RBAC pre-checks, and circuit-breaking HTTP proxying (`ResilientServiceProxy`) to internal microservices.

## Key Responsibilities
- Public auth proxy: `/api/v1/auth/{register,verify-email,verify-email/resend,login,password-reset/*,google/*,refresh}` (tighter rate limit: 30 req/min).
- Authenticated self/account proxy: `/api/v1/auth/{logout,logout-all,change-password}`, `/api/v1/account`.
- Claimant-only records & backup proxy (`403` for `admin`): `/api/v1/entries*`, `/api/v1/backup/{export,import}`, `/api/v1/auth/forwarding-alias`, `/api/v1/records/email-drafts*`.
- Authenticated inbound email webhook (1 MB cap, attachment stripping, per-IP & per-alias rate limit): `POST /api/v1/inbound/email`.
- Admin-only management & audit proxy (`403` for `claimant`): `/api/v1/admin/{users*,audit-events*}`.
- Emits signed internal service-JWT audit events (`rbac.access.denied`, `auth.login.failed`) to `audit-service`.

## Environment Variables
| Variable | Purpose | Default |
|---|---|---|
| `PORT` | HTTP listen port | `3000` |
| `IDENTITY_SERVICE_URL` | Upstream `identity-service` URL | `http://identity-service:3001` |
| `RECORDS_SERVICE_URL` | Upstream `records-service` URL | `http://records-service:3002` |
| `AUDIT_SERVICE_URL` | Upstream `audit-service` URL | `http://audit-service:3003` |
| `JWKS_URL` | Ed25519 JWKS endpoint | `http://identity-service:3001/.well-known/jwks.json` |
| `CORS_ORIGIN` | Allowed browser origin | `http://localhost:8080` |
| `ED25519_PRIVATE_KEY_PEM` | Ed25519 key for internal `audit:write` calls | — |
| `INBOUND_EMAIL_WEBHOOK_SECRET` | Shared secret (`X-LogHunt-Inbound-Secret`) for `POST /api/v1/inbound/email` | — |

## Verification & Tests
- `npm run typecheck`
- `npm run test` (covered by `tests/contract/rbacMatrix.contract.test.ts` and `tests/integration/*.test.ts`)
