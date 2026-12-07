# LogHunt Identity Service (`identity-service`)

## Bounded Context
Owns user authentication, explicit privacy consent (`ConsentRecord`), `HttpOnly` rotating refresh-token sessions (`AuthenticatedSession`), single-use verification and reset tokens (`AuthToken`), Ed25519 JWT signing + JWKS publication (`/.well-known/jwks.json`), authenticated password changes (`/v1/auth/change-password`), and privacy-restricted admin role management in its isolated `identity_db` PostgreSQL database.

## Security Invariants
- Passwords hashed with Node built-in `scrypt` (`N: 16384`, `r: 8`, `p: 1`, `keylen: 64`) with per-user 16-byte random salts and `timingSafeEqual` verification.
- Non-enumerating auth responses on login, password reset, and verification email resend (`/v1/auth/verify-email/resend`).
- Pre-activation email verification required before newly registered accounts become active.
- Unbundled explicit privacy consent (`consentAccepted: true`) required before cloud registration.
- Google OIDC PKCE + JWKS ID-token verification strictly requires `email_verified === true`.
- Refresh-token reuse revokes the entire session family (`AuthenticatedSession.revokedAt`).
- Atomic last-admin protection (`409 last_admin_protected`) on role demotion and account deletion.
- Cross-service account deletion invokes `DELETE /internal/v1/users/:userId/records` on `records-service` with a scoped `records:purge` service JWT before cascading `identity_db` deletion.
- Claimant forwarding alias management (`/v1/auth/forwarding-alias`) and internal sender+alias verification (`POST /internal/v1/forwarding-alias/verify` requiring `X-LogHunt-Inbound-Secret` and matching verified account email).

## Environment Variables
| Variable | Purpose |
|---|---|
| `PORT` | HTTP listen port (`3001`) |
| `DATABASE_URL` | Isolated `identity_db` PostgreSQL connection string |
| `ED25519_PRIVATE_KEY_PEM` | PKCS#8 Ed25519 private key for user JWTs & internal service tokens |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` | Pluggable SMTP mailer (Mailpit locally, Cloud SMTP in GCP) |
| `APP_BASE_URL` | Public base URL used in verification and reset emails |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Optional Google OIDC PKCE credentials |
| `RECORDS_SERVICE_URL`, `AUDIT_SERVICE_URL` | Internal microservice URLs |
| `INBOUND_EMAIL_DOMAIN` | Domain used to format claimant forwarding addresses |
| `INBOUND_EMAIL_WEBHOOK_SECRET` | Shared secret authenticating internal alias-verification calls |

## Verification & Tests
- `npm run typecheck`
- `npm run test` (`tests/unit/securityCrypto.test.ts`, `tests/integration/cloudAuthAndEntries.test.ts`, `tests/integration/privacyAndDeletion.test.ts`)
