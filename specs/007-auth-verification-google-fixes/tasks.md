---

description: "Task list for Email Verification Fixes and Continue with Google"
---

# Tasks: Email Verification Fixes and Continue with Google

**Input**: Design documents from `/specs/007-auth-verification-google-fixes/`  
**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/auth-api.md`, `quickstart.md`

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Verify baseline workspace build and test suite before applying fixes

- [X] T001 Run baseline typecheck and unit test suite via `npm run typecheck && npm test` in repository root

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared contract, schema, and repository primitives required by multiple user stories

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T002 Add `'oauth_exchange'` to `AuthTokenPurpose` (citing `AuthToken.purpose` in [data-model.md](file:///Users/adilmir/sdd_lab/loghunt/specs/007-auth-verification-google-fixes/data-model.md)) and add `googleExchangeSchema` in `packages/contracts/src/security.ts`
- [X] T003 [P] Add PostgreSQL migration `services/identity-service/migrations/002_oauth_exchange_purpose.sql` updating `auth_tokens.chk_purpose_valid` to include `'oauth_exchange'` (citing `AuthToken.purpose` in [data-model.md](file:///Users/adilmir/sdd_lab/loghunt/specs/007-auth-verification-google-fixes/data-model.md))
- [X] T004 Add `updatePendingUserPassword(userId, passwordHash)` (citing `UserAccount.passwordHash` and `UserAccount.status` in [data-model.md](file:///Users/adilmir/sdd_lab/loghunt/specs/007-auth-verification-google-fixes/data-model.md)) and update `linkGoogleSub` to clear unverified `passwordHash` and set `status = 'active'` and `emailVerified = true` (citing `UserAccount.googleSub`, `UserAccount.emailVerified`, `UserAccount.passwordHash`, `UserAccount.status` in [data-model.md](file:///Users/adilmir/sdd_lab/loghunt/specs/007-auth-verification-google-fixes/data-model.md)) in `services/identity-service/src/db.ts`

**Checkpoint**: Foundation ready — user story implementation can now begin in parallel

---

## Phase 3: User Story 1 - Working Email Verification Link on Account Creation (Priority: P1) 🎯 MVP

**Goal**: Ensure email verification links generated on account creation open our application cleanly and verify the email address without an invalid-mode error page.

**Independent Test**: Create a new account, open the verification URL (`?verifyEmailToken=...` or `?oobCode=...` with optional `mode=verifyEmail`), confirm no invalid-mode error appears, and verify the account transitions to active and can sign in.

### Implementation for User Story 1

- [X] T005 [P] [US1] Update `sendVerificationEmail` in `services/identity-service/src/googleIdentity.ts` to set `canHandleCodeInApp: true` when `continueUrl` is provided so Identity Platform verification links target the application directly
- [X] T006 [P] [US1] Update `src/App.tsx` URL parameter detection to recognize `mode=verifyEmail` alongside `verifyEmailToken` and `oobCode` so the verification modal opens automatically
- [X] T007 [US1] Update `src/components/AuthModal.tsx` auto-verification `useEffect` to verify both `verifyEmailToken` and `oobCode` query parameters on mount, display clear confirmation and Sign In action on success, and display a clear error with resend option on expired/invalid tokens (citing `AuthToken.consumedAt` and `AuthToken.expiresAt` in [data-model.md](file:///Users/adilmir/sdd_lab/loghunt/specs/007-auth-verification-google-fixes/data-model.md))
- [X] T008 [P] [US1] Add unit/component tests for `verifyEmailToken` and `oobCode` auto-verification and invalid/expired token recovery in `tests/unit/authModalVerification.test.tsx`

**Checkpoint**: User Story 1 is independently functional and testable

---

## Phase 4: User Story 2 - Re-Sending Verification When Re-Registering an Unverified Account (Priority: P1)

**Goal**: When a user submits account creation with an email address belonging to a previously unverified (`pending_verification`) account, update the pending password and dispatch a fresh verification email while keeping verified accounts non-enumerating.

**Independent Test**: Register an email without verifying it, submit the Create Account form again with the same email, confirm a fresh verification email is sent, verify the email, and sign in with the latest password.

### Implementation for User Story 2

- [X] T009 [US2] Update `POST /v1/auth/register` in `services/identity-service/src/routes/auth.ts` to handle existing users with `status === 'pending_verification' && !emailVerified` by calling `repo.updatePendingUserPassword`, issuing a fresh `email_verification` token (citing `AuthToken.purpose`, `AuthToken.tokenHash`, `AuthToken.expiresAt` in [data-model.md](file:///Users/adilmir/sdd_lab/loghunt/specs/007-auth-verification-google-fixes/data-model.md)) or dispatching via `googleIdentity.sendVerificationEmail`, and emitting `account.verification_resent`, while keeping active/disabled accounts non-enumerating
- [X] T010 [P] [US2] Add integration tests covering re-registration of unverified accounts (local mailer and `googleIdentity` modes) and non-enumeration of active accounts in `tests/integration/identityRegisterUnverified.test.ts`

**Checkpoint**: User Stories 1 AND 2 both work independently

---

## Phase 5: User Story 3 - Working "Continue with Google" Authentication (Priority: P1)

**Goal**: Make "Continue with Google" redirect back to the application with a single-use exchange code (or clear error/cancellation notice), establish an authenticated session, and support Google OIDC configuration in deployment manifests.

**Independent Test**: Click "Continue with Google", complete Google authentication (or cancel), confirm redirect back to LogHunt with an active authenticated session (or clear cancellation message on cancel) and no raw JSON responses.

### Implementation for User Story 3

- [X] T011 [US3] Update `GET /v1/auth/google/start` and `GET /v1/auth/google/callback` in `services/identity-service/src/routes/auth.ts` to redirect (`302`) to `${appBaseUrl}/?googleAuth=error&reason=...` on cancellation/errors and to `${appBaseUrl}/?googleAuth=success&code=...` with a 5-minute single-use `oauth_exchange` token (citing `AuthToken.purpose`, `AuthToken.tokenHash`, `AuthToken.expiresAt` in [data-model.md](file:///Users/adilmir/sdd_lab/loghunt/specs/007-auth-verification-google-fixes/data-model.md)) and refresh cookie on success
- [X] T012 [US3] Add `POST /v1/auth/google/exchange` in `services/identity-service/src/routes/auth.ts` to consume the single-use `oauth_exchange` token (citing `AuthToken.consumedAt` in [data-model.md](file:///Users/adilmir/sdd_lab/loghunt/specs/007-auth-verification-google-fixes/data-model.md)) and return `{ accessToken, expiresInSeconds, user }` with refresh cookie
- [X] T013 [P] [US3] Add `exchangeGoogleCode(code)` in `src/storage/authClient.ts`
- [X] T014 [US3] Update `src/App.tsx` and `src/components/AuthModal.tsx` to handle `?googleAuth=success&code=...` (calling `authClient.exchangeGoogleCode` and cleaning URL) and `?googleAuth=error&reason=...` (opening `AuthModal` with a clear non-technical error/cancellation message)
- [X] T015 [P] [US3] Add optional `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` env entries to `infra/k8s/overlays/gcp/patches/identity-service.yaml` and `infra/docker/.env.example`
- [X] T016 [P] [US3] Add integration tests for `GET /v1/auth/google/start`, `GET /v1/auth/google/callback` redirects (success, cancel, unverified-account linking, unconfigured), and `POST /v1/auth/google/exchange` single-use enforcement in `tests/integration/identityGoogleAuth.test.ts`

**Checkpoint**: All three user stories are independently functional and testable

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final verification across all workspaces and documentation alignment

- [X] T017 Run full typecheck, unit/integration test suite, and production build via `npm run typecheck && npm test && npm run build`
- [X] T018 [P] Verify `specs/007-auth-verification-google-fixes/quickstart.md` scenarios against implemented behavior

---

## Phase 7: Convergence

- [X] T019 Update `AuthClient.authorizedFetch` in `src/storage/authClient.ts` to resolve relative API paths through `apiUrl(url)` so cross-origin `getAccount()` and authenticated API calls target `VITE_API_BASE_URL` instead of returning 404 on GitHub Pages per FR-008 / US3/AC1 (partial)
- [X] T020 Add unit test in `tests/unit/authClientUrl.test.ts` verifying `AuthClient.authorizedFetch` prefixes relative `/api/...` paths with `VITE_API_BASE_URL` per SC-003 (missing)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — run first to establish baseline.
- **Foundational (Phase 2)**: Depends on Phase 1 — BLOCKS all user stories (`T002`, `T003`, `T004`).
- **User Story 1 (Phase 3)**: Depends on Phase 2 (`T005`–`T008`).
- **User Story 2 (Phase 4)**: Depends on Phase 2 (`T009`–`T010`).
- **User Story 3 (Phase 5)**: Depends on Phase 2 (`T011`–`T016`).
- **Polish (Phase 6)**: Depends on Phases 3, 4, and 5.

### Parallel Opportunities

- Within Phase 2: `T003` (SQL migration) can run in parallel with `T002`/`T004`.
- Once Phase 2 completes, US1 (`Phase 3`), US2 (`Phase 4`), and US3 (`Phase 5`) can be implemented in parallel, noting `services/identity-service/src/routes/auth.ts` is touched by both US2 (`T009`) and US3 (`T011`, `T012`) and `src/App.tsx`/`src/components/AuthModal.tsx` are touched by US1 (`T006`, `T007`) and US3 (`T014`).
- Within US1: `T005` and `T006` can run in parallel.
- Within US3: `T013`, `T015`, and `T016` (once `T011`/`T012` contracts are in place) can run in parallel with frontend integration.

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 & Phase 2 (`T001`–`T004`).
2. Complete Phase 3 (`T005`–`T008`) and validate email verification link handling end-to-end.
3. Proceed to Phase 4 (`T009`–`T010`) and Phase 5 (`T011`–`T016`), then Phase 6 (`T017`–`T018`).
