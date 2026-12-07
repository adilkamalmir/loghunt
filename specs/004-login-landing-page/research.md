# Research: Login Landing Page & Direct Account Access

**Feature**: `004-login-landing-page`
**Date**: 2026-12-06

## Decisions

### 1. Landing Page & Route Gating Strategy
- **Decision**: Render the login/sign-up page directly at the root view (`/`) when no active authenticated session exists, replacing the prior unauthenticated welcome/local-workspace landing flow. Once authenticated, render the job-search logging workspace (`EntryForm`, `EntryList`, `SummaryBar`, `Layout`).
- **Rationale**: Directly satisfies FR-001, FR-002, FR-006, and FR-007. Keeping the gate at the top-level application shell (`src/App.tsx`) ensures no job-search logging components or user records mount or render before authentication.
- **Alternatives considered**:
  - Modal overlay on top of the workspace: Rejected because it leaks workspace UI behind the backdrop and does not make login the true landing page.
  - Separate `/login` route with client-side router: Unnecessary complexity for a single-page app without a full multi-page router; conditional rendering at root with URL/history normalization achieves the same behavior cleanly.

### 2. Removing Email Verification Requirement
- **Decision**: Auto-activate newly registered accounts immediately upon sign-up in both the frontend auth flow (`AuthModal` / `LoginPage`) and `services/identity-service` (marking new accounts as verified/active on creation and returning an active session immediately, without requiring a verification token or code).
- **Rationale**: Satisfies FR-004 and FR-005, eliminating onboarding friction as requested by the user ("remove the email verification step for now"). Existing verification endpoints/fields can remain dormant or optional in the schema so re-enabling email verification later is non-breaking.
- **Alternatives considered**:
  - Hard-deleting all verification columns/code: Rejected because keeping the field optional/default-true avoids a destructive schema migration if verification is re-enabled later.

### 3. Input Validation & Error Handling
- **Decision**: Validate email format and password requirements at both the UI form boundary and the `identity-service` / `api-gateway` boundary using Zod schemas, and return generic, non-leaking authentication failure messages on invalid login attempts.
- **Rationale**: Complies with Constitution Principle III (Strict Input Validation) and Principle I (Security-First Architecture: fail closed, no stack traces or account-enumeration leaks).
- **Alternatives considered**:
  - Client-only validation: Rejected as a security violation of Principle III.
