# Research & Technical Decisions: Government-Style Landing Page and Verified Email Authentication

**Feature**: `006-gov-landing-verified-auth`  
**Date**: 2026-12-06

## 1. Existing Architecture & Gap Analysis

- **Decision**: Build on the existing LogHunt monorepo (`src/` React 19 + Vite 6 + Tailwind CSS v4 frontend, `packages/contracts` Zod schemas, `services/api-gateway` Fastify 5 reverse proxy, and `services/identity-service` Fastify 5 + PostgreSQL + Nodemailer identity microservice).
- **Rationale**: The repository already implements the microservice boundaries, JWT/JWKS verification (`jose`), scrypt password hashing, audit event emission (`audit-service`), and Gov-Canada-inspired visual tokens (`#26374A` slate-navy and `#AF3C43` civic red) in `Layout.tsx` and `WelcomePage.tsx`. Reusing these preserves Constitution Principle IV (Microservice Architecture) and Principle I (Security-First).
- **Gaps Identified in Current Codebase**:
  1. `WelcomePage.tsx` lacks a visible link to the public source code repository (`https://github.com/adilkamalmir/loghunt`).
  2. `AuthModal.tsx` still exposes a `magic-link` tab and URL parameter handling (`magicToken`), and `identity-service` + `api-gateway` + `authClient.ts` still expose magic-link endpoints.
  3. `services/identity-service/src/routes/auth.ts` has `const autoVerify = true;` hardcoded during `/v1/auth/register`, bypassing email verification before account activation, and lacks a dedicated `POST /v1/auth/verify-email/resend` endpoint for unverified users.
  4. `identity-service`, `api-gateway`, `authClient.ts`, and `AccountDrawer.tsx` lack an authenticated password-change endpoint (`POST /v1/auth/change-password`) and UI form.
- **Alternatives Considered**: Creating a separate auth service or replacing Fastify/React with another stack. Rejected because it would violate existing workspace conventions and duplicate working infrastructure.

## 2. Pre-Activation Email Verification Flow

- **Decision**: Enforce `emailVerificationRequired` in `identity-service` so newly registered accounts default to `status = 'pending_verification'` and `email_verified = false`, generate a 24-hour single-use opaque verification token (stored as SHA-256 hash), and send the verification link via `mailer.ts`. Add `POST /v1/auth/verify-email/resend` (rate-limited, non-enumerating) so unverified users can request a fresh verification email if their link expired or was lost.
- **Rationale**: Directly satisfies the requirement that the backend verify email addresses before activating accounts, while complying with Constitution Principle I (deny-by-default) and Principle V (verified identity).
- **Alternatives Considered**:
  - Auto-activating accounts on registration (current bug in `auth.ts`): Rejected as insecure and contrary to user requirements.
  - 6-digit numeric OTP only: Rejected in favor of high-entropy opaque URL tokens (already supported by `generateOpaqueToken()` and `?verifyEmailToken=` deep-link handling), which provide stronger brute-force resistance while supporting manual token entry as a fallback.

## 3. Removal of Magic-Link Authentication

- **Decision**: Remove the `magic-link` tab, state, and `magicToken` query-param handling from `AuthModal.tsx`, remove magic-link client methods from `src/storage/authClient.ts`, and disable/remove `/v1/auth/magic-link/request` and `/v1/auth/magic-link/verify` routes (or return `410 Gone` / remove route registration) in `identity-service` and `api-gateway`. Keep `signin` (email + password) and `register` (create account + verify email) as the primary simple authentication flows.
- **Rationale**: Explicitly requested ("keep it simple (remove magic link)"), reduces attack surface, and simplifies UX.
- **Alternatives Considered**: Hiding only the UI tab while leaving backend endpoints active. Rejected because Constitution Principle I requires minimizing unused attack surfaces.

## 4. Authenticated Password Change

- **Decision**: Add `POST /v1/auth/change-password` in `identity-service` (proxied via `api-gateway` at `POST /api/v1/auth/change-password` with `selfGuard`), validated by a Zod schema in `packages/contracts`. Require the authenticated user's `currentPassword` and `newPassword`, verify `currentPassword` against the stored scrypt hash, reject if `newPassword === currentPassword` or fails password policy, update `password_hash`, increment `token_version` / revoke other sessions if desired (or keep current session active while revoking other sessions), and emit a tamper-evident `account.password_changed` audit event. Expose a "Change Password" section inside `AccountDrawer.tsx`.
- **Rationale**: Satisfies authenticated password change cleanly, reuses existing `verifyPassword`/`hashPassword` and `selfGuard` RBAC (`account:self`), and adheres to Constitution Principle V (audit logging of sensitive account actions).
- **Alternatives Considered**: Reusing unauthenticated `password-reset/request` for signed-in users. Rejected because requiring an email round-trip while already signed in is poor UX and doesn't verify the current password directly.

## 5. Civic Welcome Page & Source Code Transparency

- **Decision**: Enhance `WelcomePage.tsx` (and `Layout.tsx` footer/header as appropriate) to ensure a cohesive Canadian public-service visual style (`#26374A` primary, `#AF3C43` accent, high-contrast WCAG AA typography, clear service summary, independence notice) and include a clearly labeled, accessible link (`rel="noopener noreferrer"`, `target="_blank"`) to `https://github.com/adilkamalmir/loghunt`.
- **Rationale**: Meets both functional and trust requirements: users see an authoritative civic-style welcome page, know it is independent open-source software, and can inspect the source code directly.
- **Alternatives Considered**: Placing the source code link only in a buried modal. Rejected because visibility on the welcome/landing page was explicitly requested.
