---

description: "Task list for Government-Style Landing Page and Verified Email Authentication"
---

# Tasks: Government-Style Landing Page and Verified Email Authentication

**Input**: Design documents from `/specs/006-gov-landing-verified-auth/`  
**Prerequisites**: [plan.md](file:///Users/adilmir/sdd_lab/loghunt/specs/006-gov-landing-verified-auth/plan.md), [spec.md](file:///Users/adilmir/sdd_lab/loghunt/specs/006-gov-landing-verified-auth/spec.md), [research.md](file:///Users/adilmir/sdd_lab/loghunt/specs/006-gov-landing-verified-auth/research.md), [data-model.md](file:///Users/adilmir/sdd_lab/loghunt/specs/006-gov-landing-verified-auth/data-model.md), [auth-api.yaml](file:///Users/adilmir/sdd_lab/loghunt/specs/006-gov-landing-verified-auth/contracts/auth-api.yaml), [quickstart.md](file:///Users/adilmir/sdd_lab/loghunt/specs/006-gov-landing-verified-auth/quickstart.md)

**Tests**: Automated unit, integration, and end-to-end verification tasks are included in the relevant phases to ensure constitution compliance (Input Validation & Security Testing gate) and independent story testability.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., `[US1]`, `[US2]`, `[US3]`, `[US4]`)
- Exact file paths are included in every task description.

---

## Phase 1: Setup (Shared Contracts & Configuration)

**Purpose**: Establish shared request/response validation schemas and verify baseline build health before modifying services or UI.

- [X] T001 Verify baseline workspace typecheck and test suite execution via `package.json` scripts (`npm run typecheck` and `npm test`)
- [X] T002 Add Zod schemas for `resendVerificationSchema` (`User Account.email` per `data-model.md`) and `changePasswordSchema` (`Password Change Request.currentPassword` and `Password Change Request.newPassword` per `data-model.md`) in `packages/contracts/src/domain.ts` (or `packages/contracts/src/security.ts`) and export them from `packages/contracts/src/index.ts`
- [X] T003 [P] Add `account.password_changed` and `account.verification_resent` event types to `packages/contracts/src/audit.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Remove legacy magic-link surface area and wire shared gateway/client plumbing required across all authentication stories.

**⚠️ CRITICAL**: Complete this phase before implementing user story flows so no magic-link endpoints or client helpers remain active.

- [X] T004 Remove `/v1/auth/magic-link/request` and `/v1/auth/magic-link/verify` routes (and magic-link token generation/consumption usage) from `services/identity-service/src/routes/auth.ts`
- [X] T005 [P] Update `services/api-gateway/src/routes.ts` to remove magic-link proxy allowances (if any) and explicitly proxy `/api/v1/auth/verify-email/resend` and `/api/v1/auth/change-password` to `identity-service`
- [X] T006 [P] Remove magic-link client methods (`requestMagicLink`, `verifyMagicLink`) and add `resendVerificationEmail` and `changePassword` methods in `src/storage/authClient.ts`

**Checkpoint**: Foundation ready — magic-link surface removed and shared contracts/gateway/client plumbing in place.

---

## Phase 3: User Story 1 - Civic-Style Welcome Landing Page with Source Code Link (Priority: P1) 🎯 MVP

**Goal**: Provide a working, accessible Canadian public-service-styled welcome page with an independence disclaimer, a visible working link to the LogHunt source code repository, and clear navigation to sign in or create an account.

**Independent Test**: Visit the application root unauthenticated and verify the Gov-Canada-style welcome layout, independence notice, working link to `https://github.com/adilkamalmir/loghunt`, and Sign In / Create Account entry points with no magic-link option.

- [X] T007 [P] [US1] Add a clearly labeled, accessible source code link (`https://github.com/adilkamalmir/loghunt`, `target="_blank"`, `rel="noopener noreferrer"`) and refine the Gov-Canada-inspired welcome card/actions in `src/components/WelcomePage.tsx`
- [X] T008 [P] [US1] Ensure the application footer/header in `src/components/Layout.tsx` complements `WelcomePage.tsx` with consistent civic styling and optional footer source-code link
- [X] T009 [US1] Verify unauthenticated entry routing in `src/App.tsx` renders `WelcomePage.tsx` cleanly as the default landing experience and opens `AuthModal.tsx` on Sign In / Create Account click
- [X] T010 [P] [US1] Add unit tests verifying `WelcomePage.tsx` renders civic headings, independence notice, working source code link, and auth/guide triggers in `tests/unit/WelcomePage.test.tsx`

**Checkpoint**: User Story 1 is independently functional and testable as the MVP landing experience.

---

## Phase 4: User Story 2 - Account Creation with Pre-Activation Email Verification (Priority: P1)

**Goal**: Enforce backend email verification before activating newly registered accounts, allow unverified users to resend verification emails (rate-limited), and handle verification links cleanly in the UI.

**Independent Test**: Register a new email, confirm account starts in `pending_verification` and login is denied, activate via `POST /v1/auth/verify-email` (or `?verifyEmailToken=` UI flow), and confirm account transitions to `active`.

- [X] T011 [US2] Fix `services/identity-service/src/routes/auth.ts` (`POST /v1/auth/register`) to respect `emailVerificationRequired` instead of hardcoding `autoVerify = true`, creating accounts with `User Account.status = 'pending_verification'`, `User Account.email_verified = false`, `User Account.roles = ['claimant']`, `User Account.password_hash`, `User Account.token_version`, `User Account.created_at`, and `User Account.updated_at` per `data-model.md`
- [X] T012 [US2] Ensure `POST /v1/auth/register` and `POST /v1/auth/verify-email` in `services/identity-service/src/routes/auth.ts` and `services/identity-service/src/db.ts` enforce `Email Verification Token.purpose = 'email_verification'`, `Email Verification Token.token_hash`, `Email Verification Token.expires_at` (24h), `Email Verification Token.consumed_at`, and `Email Verification Token.created_at` per `data-model.md`, rejecting expired or already-used tokens
- [X] T013 [US2] Implement `POST /v1/auth/verify-email/resend` in `services/identity-service/src/routes/auth.ts` with rate limiting and non-enumerating `202` responses per `contracts/auth-api.yaml`
- [X] T014 [US2] Update `src/components/AuthModal.tsx` to support account creation confirmation, verification-required notice on unverified login (`403 email_not_verified`), resend-verification action, and `?verifyEmailToken=` completion feedback
- [X] T015 [P] [US2] Add integration tests for registration (`pending_verification`), blocked unverified login, token verification activation, expired/reused token rejection, and verification resend in `tests/integration/identityVerification.test.ts`

**Checkpoint**: User Stories 1 and 2 work independently — new accounts require verified email before activation.

---

## Phase 5: User Story 3 - Simple Email and Password Sign-In (Priority: P1)

**Goal**: Provide a simple, predictable email-and-password sign-in and sign-out experience with zero magic-link UI or flows.

**Independent Test**: Sign in with an active verified account's email and password, verify invalid credentials fail with generic non-enumerating errors, verify no magic-link tab exists, and sign out cleanly.

- [X] T016 [US3] Remove `magic-link` tab, `magicToken` URL parameter parsing, and magic-link state/handlers from `src/components/AuthModal.tsx`, leaving simple `signin`, `register`, and `reset` (or `signin`/`register`) flows
- [X] T017 [US3] Verify `POST /v1/auth/login` and `POST /v1/auth/logout` in `services/identity-service/src/routes/auth.ts` and `services/identity-service/src/routes/account.ts` manage `User Session.refresh_token_hash`, `User Session.expires_at`, and `User Session.revoked_at` per `data-model.md` and return generic non-enumerating `401` errors on invalid credentials
- [X] T018 [P] [US3] Add unit tests for `AuthModal.tsx` confirming absence of magic-link option and validating sign-in/registration error handling in `tests/unit/AuthModal.test.tsx`

**Checkpoint**: User Stories 1, 2, and 3 are all independently functional.

---

## Phase 6: User Story 4 - Authenticated Password Change (Priority: P2)

**Goal**: Enable signed-in users to change their password from account settings by verifying their current password and setting a valid new password.

**Independent Test**: Sign in, open Account drawer, submit current password and new password, sign out, and confirm old password is rejected and new password succeeds.

- [X] T019 [US4] Implement `POST /v1/auth/change-password` protected by `selfGuard` in `services/identity-service/src/routes/account.ts` (or `auth.ts`), validating `Password Change Request.currentPassword` and `Password Change Request.newPassword` per `data-model.md`, verifying current scrypt hash, updating `User Account.password_hash` and `User Account.updated_at`, incrementing `User Account.token_version` (or revoking other sessions), and emitting `account.password_changed` audit event
- [X] T020 [US4] Add `updateUserPasswordHash` helper in `services/identity-service/src/db.ts` if not already present, ensuring atomic password update and session/token version handling
- [X] T021 [US4] Add a "Change Password" form (current password, new password, confirm new password, validation, success/error feedback) inside `src/components/AccountDrawer.tsx` wired to `authClient.changePassword`
- [X] T022 [P] [US4] Add integration and unit tests covering successful password change, wrong current password (`401`), identical/weak new password (`400`), and post-change login verification in `tests/integration/changePassword.test.ts`

**Checkpoint**: All user stories (US1–US4) are independently implemented and tested.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: End-to-end verification, documentation sync, and constitution quality gates.

- [X] T023 [P] Add or update Playwright E2E test covering landing page + source code link + registration/verification + sign-in + password change in `tests/e2e/landing-auth.spec.ts`
- [X] T024 [P] Update `services/identity-service/README.md` and `services/api-gateway/README.md` (if present) to reflect removed magic-link endpoints and new `/verify-email/resend` and `/change-password` endpoints per Constitution Principle VI
- [X] T025 Run full validation suite from `specs/006-gov-landing-verified-auth/quickstart.md` (`npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e`) and confirm all checks pass

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Starts immediately — defines shared Zod schemas and audit event types.
- **Foundational (Phase 2)**: Depends on Phase 1 — removes magic-link endpoints/methods and wires gateway/client plumbing. **Blocks all user stories.**
- **User Story 1 (Phase 3 - P1)**: Depends on Phase 2 (can run in parallel with US2/US3 once Phase 2 completes).
- **User Story 2 (Phase 4 - P1)**: Depends on Phase 2 (backend verification + `AuthModal` registration/verification UI).
- **User Story 3 (Phase 5 - P1)**: Depends on Phase 2 (and coordinates on `AuthModal.tsx` with US2).
- **User Story 4 (Phase 6 - P2)**: Depends on Phase 2 and US3 (requires authenticated session to access `AccountDrawer.tsx` and `selfGuard`).
- **Polish (Phase 7)**: Depends on Phases 3–6 completion.

### Parallel Opportunities

- **Phase 1**: `T002` and `T003` can run in parallel.
- **Phase 2**: `T005` and `T006` can run in parallel after/alongside `T004`.
- **Phase 3 (US1)**: `T007`, `T008`, and `T010` can run in parallel.
- **Phase 4 (US2)**: `T011`–`T013` (backend) can proceed in parallel with `T015` (tests), followed by `T014` (`AuthModal.tsx`).
- **Phase 6 (US4)**: `T019`–`T020` (backend) and `T021` (UI) can run in parallel once `authClient.changePassword` (`T006`) is ready.
- **Phase 7**: `T023` and `T024` can run in parallel before `T025`.

---

## Parallel Example: User Story 1

```bash
# Run WelcomePage, Layout, and WelcomePage unit test tasks in parallel:
Task: "T007 [P] [US1] Add source code link and refine Gov-Canada-inspired welcome card in src/components/WelcomePage.tsx"
Task: "T008 [P] [US1] Ensure Layout.tsx header/footer complements WelcomePage.tsx"
Task: "T010 [P] [US1] Add unit tests for WelcomePage.tsx in tests/unit/WelcomePage.test.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (Setup) and Phase 2 (Foundational).
2. Complete Phase 3 (User Story 1 — Welcome landing page + source code link + auth entry).
3. Validate independently via `tests/unit/WelcomePage.test.tsx` and browser inspection.

### Incremental Delivery

1. Setup + Foundational → Magic-link removed, contracts and gateway ready.
2. **US1 (P1)** → Working Gov-Canada-style landing page with source code link.
3. **US2 (P1)** → Pre-activation email verification enforced on registration + resend flow.
4. **US3 (P1)** → Simple email/password sign-in and sign-out (no magic link).
5. **US4 (P2)** → Authenticated password change in `AccountDrawer.tsx` and `identity-service`.
6. **Polish** → E2E validation (`quickstart.md`) and service documentation updates.

---

## Phase 8: Convergence

- [X] T026 Implement a Google Identity Service / Identity Platform (`identitytoolkit.googleapis.com`) email-verification and credential adapter in `services/identity-service/src/googleIdentity.ts` and `services/identity-service/src/routes/auth.ts` (with `accounts:signUp`, `accounts:sendOobCode` for `VERIFY_EMAIL`, `accounts:update` for `oobCode` verification, and `accounts:signInWithPassword` / `accounts:lookup` sync) so email registration and pre-activation verification work without SMTP when `IDENTITY_PLATFORM_API_KEY` is configured per FR-007 (partial)
- [X] T027 Support completing Google Identity email verification (`oobCode` query parameter and verified-status sync on login/resend) and password updates (`accounts:update` / local hash sync) in `services/identity-service/src/routes/account.ts`, `src/components/AuthModal.tsx`, and `src/App.tsx` per FR-008 (partial)
- [X] T028 Enable Google Cloud Identity Platform (`identitytoolkit.googleapis.com`), create/bind the API key secret and `APP_BASE_URL=https://34.8.100.239.nip.io` in `infra/k8s/overlays/gcp/patches/identity-service.yaml` and GKE `loghunt` namespace, and roll out updated `identity-service` and `web` containers per US2/AC1 (missing)
- [X] T029 Add unit/integration tests in `tests/integration/googleIdentityVerification.test.ts` covering Google Identity registration, verification email dispatch, `oobCode` activation, unverified-login blocking, resend, and password change per FR-007 (missing)

---

## Phase 9: Convergence

- [X] T030 Update Google Cloud Identity Platform `notification.sendEmail.callbackUri` in project `sylvan-cycle-424700-c4` from `https://sylvan-cycle-424700-c4.firebaseapp.com/__/auth/action` (which renders `"The selected page mode is invalid."` due to empty `apiKey=`) to `https://adilkamalmir.github.io/loghunt/` so verification email links route directly to LogHunt's `?oobCode=` handler per FR-008 (partial)
- [X] T031 Auto-submit verification when `?oobCode=` is present on load in `src/components/AuthModal.tsx` and clear the query parameter via `window.history.replaceState` after verification so clicking the verification email link activates the account seamlessly per US2/AC3 (partial)
