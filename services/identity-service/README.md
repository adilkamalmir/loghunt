# LogHunt Identity Service (`identity-service`)

## Bounded Context
Owns user authentication, explicit privacy consent (`ConsentRecord`), `HttpOnly` rotating refresh-token sessions (`AuthenticatedSession`), single-use verification/reset/magic-link tokens (`AuthToken`), Ed25519 JWT signing + JWKS publication (`/.well-known/jwks.json`), and privacy-restricted admin role management in its isolated `identity_db` PostgreSQL database.

## Security Invariants
- Passwords hashed with `argon2id` (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`).
- Non-enumerating auth responses on login, password reset, and magic-link requests.
- Unbundled explicit privacy consent (`consentAccepted: true`) required before cloud registration.
- Google OIDC PKCE + JWKS ID-token verification strictly requires `email_verified === true`.
- Refresh-token reuse revokes the entire session family (`AuthenticatedSession.revokedAt`).
- Atomic last-admin protection (`409 last_admin_protected`) on role demotion and account deletion.
- Cross-service account deletion invokes `DELETE /internal/v1/users/:userId/records` on `records-service` with a scoped `records:purge` service JWT before cascading `identity_db` deletion.

## Environment Variables
| Variable | Purpose |
|---|---|
| `PORT` | HTTP listen port (`3001`) |
| `DATABASE_URL` | Isolated `identity_db` PostgreSQL connection string |
| `JWT_PRIVATE_KEY_PEM` / `JWT_PUBLIC_KEY_PEM` | Ed25519 signing/verification keys |
| `INTERNAL_SERVICE_PRIVATE_KEY_PEM` | Ed25519 key for `records:purge` & `audit:write` service tokens |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` | Pluggable SMTP mailer (MailHog locally, Cloud SMTP in GCP) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Optional Google OIDC PKCE credentials |
| `RECORDS_SERVICE_URL`, `AUDIT_SERVICE_URL` | Internal microservice URLs |

## Verification & Tests
- `npm run typecheck`
- `npm run test` (`tests/unit/securityCrypto.test.ts`, `tests/integration/cloudAuthAndEntries.test.ts`, `tests/integration/privacyAndDeletion.test.ts`)
