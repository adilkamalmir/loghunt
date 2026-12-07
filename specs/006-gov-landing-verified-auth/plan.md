# Implementation Plan: Government-Style Landing Page and Verified Email Authentication

**Branch**: `006-gov-landing-verified-auth` | **Date**: 2026-12-06 | **Spec**: [spec.md](file:///Users/adilmir/sdd_lab/loghunt/specs/006-gov-landing-verified-auth/spec.md)

**Input**: Feature specification from `/specs/006-gov-landing-verified-auth/spec.md`

## Summary

Deliver a working, Canadian public-service-styled welcome landing page with a visible link to LogHunt's public source code (`https://github.com/adilkamalmir/loghunt`), simplify authentication by removing magic-link login, enforce pre-activation email verification in `identity-service` before newly registered accounts become active, and add authenticated password-change support across `packages/contracts`, `services/identity-service`, `services/api-gateway`, `src/storage/authClient.ts`, and `src/components/AccountDrawer.tsx`.

## Technical Context

**Language/Version**: TypeScript 5.8 (strict) on Node.js 22+ (backend services) and ES2022+ browser target (frontend)  
**Primary Dependencies**: React 19, Vite 6, Tailwind CSS v4, Zod 4 (`packages/contracts`), Fastify 5, `jose` 6, `pg` 8, `nodemailer` 10  
**Storage**: PostgreSQL (`identity-service` for `users`, `auth_tokens`, `sessions`, `consents`)  
**Testing**: Vitest 4 + Testing Library (`npm test`) and Playwright (`npm run test:e2e`)  
**Target Platform**: Modern web browsers (frontend) + Linux/macOS Node.js containers (backend microservices)  
**Project Type**: Full-stack web application + microservice workspace (`src/`, `packages/*`, `services/*`)  
**Performance Goals**: Landing page interactive in <1s; auth & verification API responses <300ms p95  
**Constraints**: Zero SIN collection; no PII or tokens in logs; deny-by-default unverified accounts; non-enumerating auth errors; WCAG AA high-contrast civic UI  
**Scale/Scope**: Single-tenant-per-user EI tracking portal; 4 frontend components/modules and 3 backend packages/services updated

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security-First Architecture**: PASS — Unverified accounts are denied sign-in by default (`pending_verification` status), magic-link attack surface is removed, verification tokens are high-entropy opaque strings stored as SHA-256 hashes with 24h expiry, and auth errors fail closed without leaking account existence.
- **II. User Privacy & Data Protection**: PASS — Data minimization enforced (only email, password credential, and consent version collected); no SIN collected; no PII/tokens written to logs.
- **III. Strict Input Validation**: PASS — All registration, verification, resend, login, and password-change payloads validated with explicit Zod schemas in `packages/contracts` at both UI and backend boundaries.
- **IV. Microservice Architecture**: PASS — Auth and verification remain encapsulated in `services/identity-service` behind `services/api-gateway` with versioned contracts in `packages/contracts` and audit events emitted to `services/audit-service`.
- **V. Authentication & Role-Based Access Control (RBAC)**: PASS — Verified email identity is required before session issuance; `POST /v1/auth/change-password` requires valid Bearer JWT + `account:self` RBAC check (`selfGuard`) and current-password verification, emitting a tamper-evident audit event.
- **VI. Comprehensive Documentation**: PASS — OpenAPI contract (`contracts/auth-api.yaml`), data model (`data-model.md`), and validation guide (`quickstart.md`) produced alongside the plan; service docs/READMEs to be updated during implementation.

*Post-Phase 1 Re-Check*: All 6 principles remain satisfied after designing `data-model.md`, `contracts/auth-api.yaml`, and `quickstart.md`.

## Project Structure

### Documentation (this feature)

```text
specs/006-gov-landing-verified-auth/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   └── auth-api.yaml    # Phase 1 OpenAPI 3.1 contract
└── tasks.md             # Phase 2 output (/speckit-tasks command)
```

### Source Code (repository root)

```text
packages/
└── contracts/
    └── src/
        └── security.ts          # Shared Zod schemas (register, verify-email, resend, login, change-password)

services/
├── api-gateway/
│   └── src/
│       └── routes.ts            # Proxy /api/v1/auth/* (remove magic-link, add change-password & verify-email/resend)
└── identity-service/
    └── src/
        ├── db.ts                # User status transitions, auth_tokens, password update
        └── routes/
            ├── auth.ts          # Enforce emailVerificationRequired, add verify-email/resend, remove magic-link
            └── account.ts       # Add authenticated POST /v1/auth/change-password (or in auth.ts with selfGuard)

src/
├── components/
│   ├── WelcomePage.tsx          # Gov-Canada-style welcome page + source code link + auth entry
│   ├── Layout.tsx               # Header/footer consistency & source code link if applicable
│   ├── AuthModal.tsx            # Remove magic-link tab/flow; keep Sign In, Create Account, Email Verification
│   └── AccountDrawer.tsx        # Add Change Password form for signed-in users
└── storage/
    └── authClient.ts            # Remove magic-link methods; add resendVerificationEmail & changePassword

tests/
├── unit/                        # Component & schema unit tests
├── integration/                 # identity-service & api-gateway auth/verification/password-change tests
└── e2e/                         # Playwright end-to-end flows
```

**Structure Decision**: Reuse the existing monorepo workspace layout (`packages/contracts`, `services/api-gateway`, `services/identity-service`, `src/`, and `tests/`) without introducing new services or packages.

## Complexity Tracking

No constitution violations or exceptions required.
