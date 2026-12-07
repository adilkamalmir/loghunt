# Implementation Plan: Email Verification Fixes and Continue with Google

**Branch**: `007-auth-verification-google-fixes` | **Date**: 2026-12-06 | **Spec**: [spec.md](file:///Users/adilmir/sdd_lab/loghunt/specs/007-auth-verification-google-fixes/spec.md)

**Input**: Feature specification from `/specs/007-auth-verification-google-fixes/spec.md`

## Summary

Fix three authentication defects in LogHunt's cloud identity flow:
1. **Broken email verification link on account creation**: Ensure verification links open our application cleanly and auto-verify both `verifyEmailToken` and `oobCode` query parameters without triggering an invalid-mode error page.
2. **Missing verification email when re-registering an unverified account**: Update `POST /v1/auth/register` in `identity-service` so re-submitting registration for an existing `pending_verification` account updates its pending password hash and dispatches a fresh verification email, while keeping active/verified accounts protected and non-enumerating.
3. **Working "Continue with Google"**: Update `GET /v1/auth/google/start` and `GET /v1/auth/google/callback` to redirect back to `APP_BASE_URL` with a short-lived single-use `oauth_exchange` token (or safe error reason on cancellation/failure), add `POST /v1/auth/google/exchange`, wire frontend handling in `App.tsx` / `authClient.ts` / `AuthModal.tsx`, and add optional Google OIDC environment/secret configuration in deployment manifests.

## Technical Context

**Language/Version**: TypeScript 5.8, Node.js 22 (backend services), React 19 (frontend SPA)  
**Primary Dependencies**: Fastify (microservices & `api-gateway`), `jose` (JWT/JWKS), `nodemailer` (SMTP mailer), `zod` (schema validation), Vite + Tailwind CSS (frontend)  
**Storage**: PostgreSQL (`identity-service` `users` and `auth_tokens` tables, with `InMemoryIdentityRepo` for unit/integration tests)  
**Testing**: Vitest (`npm test`), Playwright (`npm run test:e2e`), TypeScript `tsc --noEmit` (`npm run typecheck`)  
**Target Platform**: Web SPA (GitHub Pages / Vite) + containerized Node.js microservices (`api-gateway`, `identity-service`) on Docker / GCP Kubernetes  
**Project Type**: Web application + backend microservices monorepo  
**Performance Goals**: Verification and Google OAuth redirect/exchange complete within normal interactive web latency (<2s round-trip)  
**Constraints**: Zero PII in logs; non-enumerating registration for verified accounts; single-use hashed tokens; cross-origin safe OAuth handoff (GitHub Pages frontend to cloud `api-gateway`)  
**Scale/Scope**: Targeted bug fixes across `packages/contracts`, `services/identity-service`, `src/`, `infra/`, and `tests/`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security-First Architecture**: PASS — `oauth_exchange` tokens are opaque, SHA-256 hashed at rest, single-use, and expire in 5 minutes. Re-registering an unverified account does not leak whether a *verified* account exists. Linking an unverified local account via Google OIDC clears any unverified `passwordHash` so an attacker cannot pre-hijack with an unverified password.
- **II. User Privacy & Data Protection**: PASS — No PII, tokens, or passwords are written to logs or audit events.
- **III. Strict Input Validation**: PASS — `POST /v1/auth/google/exchange` validates `{ code }` via Zod; query parameters in `google/callback` and `AuthModal.tsx` are validated and sanitized.
- **IV. Microservice Architecture**: PASS — Changes stay within `identity-service` and `packages/contracts` (plus frontend client); no cross-service DB access.
- **V. Authentication & RBAC**: PASS — Email verification remains mandatory before email/password login; Google OIDC requires `email_verified: true`; sessions and refresh cookies are issued only after verification/exchange.
- **VI. Comprehensive Documentation**: PASS — Design, data model, API contracts, and quickstart validation steps are documented in `specs/007-auth-verification-google-fixes/`.

*Post-Design Re-Check*: All 6 principles remain satisfied after Phase 1 design (`data-model.md`, `contracts/auth-api.md`, `quickstart.md`).

## Project Structure

### Documentation (this feature)

```text
specs/007-auth-verification-google-fixes/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
│   └── auth-api.md
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
packages/
└── contracts/src/            # AuthTokenPurpose & shared Zod schemas

services/
└── identity-service/
    ├── migrations/           # auth_tokens purpose constraint (if applicable)
    └── src/
        ├── db.ts             # updatePendingUserPassword, clearPasswordHash/linkGoogleSub
        ├── googleIdentity.ts # sendVerificationEmail canHandleCodeInApp handling
        └── routes/auth.ts    # register unverified resend, google/start, google/callback, google/exchange

src/
├── App.tsx                   # Handle ?googleAuth=success&code=... and ?googleAuth=error&reason=...
├── components/AuthModal.tsx  # Auto-verify both verifyEmailToken and oobCode; display Google auth errors
└── storage/authClient.ts     # exchangeGoogleCode()

infra/
├── docker/.env.example
└── k8s/overlays/gcp/patches/identity-service.yaml

tests/                        # Unit & integration tests for identity-service & AuthModal
```

**Structure Decision**: Existing monorepo structure (`packages/contracts`, `services/identity-service`, `src/`, `infra/`, `tests/`).

## Complexity Tracking

No constitution violations.
