# Implementation Plan: Login Landing Page & Direct Account Access

**Branch**: `004-login-landing-page` | **Date**: 2026-12-06 | **Spec**: [spec.md](file:///Users/adilmir/sdd_lab/loghunt/specs/004-login-landing-page/spec.md)

**Input**: Feature specification from `/specs/004-login-landing-page/spec.md`

## Summary

Make the login/sign-up page the default landing page for unauthenticated visitors, gate all job-search logging functionality behind an authenticated session, and remove the email verification step so newly registered users can immediately sign in and log their search work.

## Technical Context

**Language/Version**: TypeScript 5.8, React 19
**Primary Dependencies**: Vite 6, Tailwind CSS v4, Zod 4, jsPDF
**Storage**: IndexedDB / local storage (client) + microservice persistence (`services/identity-service`, `services/records-service`)
**Testing**: Vitest 4 + Testing Library (unit/integration), Playwright (E2E)
**Target Platform**: Web browser (SPA) + Node.js backend microservices
**Project Type**: Web application (frontend SPA + backend microservices)
**Performance Goals**: Login/sign-up landing renders immediately (<1s); sign-in completes in <15s
**Constraints**: No PII/tokens in logs; no SIN collection; generic non-leaking auth errors
**Scale/Scope**: Single-user and multi-user web app; focused on auth landing gate and registration flow

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security-First Architecture**: PASS — Deny-by-default gating at the root landing page; no job-search UI or data exposed before authentication; generic error messages on auth failure.
- **II. User Privacy & Data Protection**: PASS — Minimal data collected (email + password); no SIN collection; no PII or tokens logged.
- **III. Strict Input Validation**: PASS — Zod schema validation at both UI form and `identity-service` API boundaries.
- **IV. Microservice Architecture**: PASS — Auth changes are scoped to `services/identity-service` and `packages/contracts`; no cross-service database coupling.
- **V. Authentication & RBAC**: PASS — All job-search logging views and endpoints require an authenticated session; ownership checks remain enforced.
- **VI. Comprehensive Documentation**: PASS — Contracts, data model, and quickstart validation guide updated alongside the plan.

*Post-Design Re-Check*: All Phase 1 artifacts (`data-model.md`, `contracts/auth-landing-contract.md`, `quickstart.md`) preserve these gates with zero violations.

## Project Structure

### Documentation (this feature)

```text
specs/004-login-landing-page/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
│   └── auth-landing-contract.md
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
src/
├── App.tsx              # Top-level auth gate & landing page routing
├── components/
│   ├── AuthModal.tsx    # Login / Sign-up UI (without email verification step)
│   ├── WelcomePage.tsx  # Replaced/updated to serve as Login Landing Page
│   └── Layout.tsx       # Authenticated workspace shell + sign-out
services/
└── identity-service/    # Auto-activate registered accounts without email verification
tests/                   # Unit, integration, and Playwright E2E tests
```
