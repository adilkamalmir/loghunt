---

description: "Task list for Login Landing Page & Direct Account Access"
---

# Tasks: Login Landing Page & Direct Account Access

**Input**: Design documents from `/specs/004-login-landing-page/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/auth-landing-contract.md`, `quickstart.md`

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3, US4)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Verify baseline build and test health before modifying auth and landing flows

- [X] T001 Verify baseline typecheck and unit tests pass via `npm run typecheck && npm test`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared auth contract and validation readiness before user story implementation

- [X] T002 Review and align auth validation schemas for `User Account.email` and `User Account.emailVerified` (per `data-model.md`) in `packages/contracts/src/`

**Checkpoint**: Foundation ready — user story implementation can now begin.

---

## Phase 3: User Story 1 - Unauthenticated Landing on Login Page (Priority: P1) 🎯 MVP

**Goal**: Make the login page the default landing page for all unauthenticated visitors at `/` and block unauthenticated access to job-search logging UI.

**Independent Test**: Open the application root URL in a fresh unauthenticated session and verify the login page renders immediately with no job-search logging controls or records visible.

### Implementation for User Story 1

- [X] T003 [US1] Update root rendering gate in `src/App.tsx` so unauthenticated visitors render the login landing page instead of the job-search workspace
- [X] T004 [P] [US1] Update `src/components/WelcomePage.tsx` (or replace with login landing view) to present the login/sign-up landing experience directly without unauthenticated workspace entry
- [X] T005 [US1] Ensure deep-linked or protected routes redirect unauthenticated users to the login landing page in `src/App.tsx`

**Checkpoint**: Unauthenticated visitors land on the login page and cannot view or access job-search logging.

---

## Phase 4: User Story 2 - Direct Account Creation Without Email Verification (Priority: P1)

**Goal**: Allow new users to sign up from the login landing page and immediately activate their account without an email verification step.

**Independent Test**: Register a brand-new account with a valid email and password and verify immediate access to the job-search logging workspace without any email verification prompt.

### Implementation for User Story 2

- [X] T006 [P] [US2] Update `services/identity-service/src/` registration handler to set `User Account.emailVerified` to `true` immediately on creation, enforce `User Account.email` uniqueness, and hash `User Account.passwordHash` (per `data-model.md`)
- [X] T007 [US2] Remove the email verification UI step/prompt from `src/components/AuthModal.tsx` so sign-up transitions directly into an active `Authentication Session.token` (per `data-model.md`)
- [X] T008 [US2] Handle duplicate email (`409 Conflict`) and validation (`400 Bad Request`) responses cleanly in `src/components/AuthModal.tsx`

**Checkpoint**: New users can sign up and immediately enter the app with zero email verification step.

---

## Phase 5: User Story 3 - Authenticated Access to Job-Search Logging (Priority: P1)

**Goal**: Direct authenticated users from the login landing page to the job-search logging workspace and enforce generic, non-leaking login errors.

**Independent Test**: Sign in with valid credentials on the login landing page and verify landing on the job-search logging workspace and ability to create a `Job-Search Log Entry`.

### Implementation for User Story 3

- [X] T009 [US3] Update `services/identity-service/src/` login handler to authenticate without checking email verification and return generic `401 Unauthorized` errors on failure
- [X] T010 [US3] Redirect already-authenticated users visiting `/` or login view directly to the job-search logging workspace in `src/App.tsx`
- [X] T011 [US3] Verify `Job-Search Log Entry.userId` ownership scoping (per `data-model.md`) remains enforced for authenticated logging in `src/App.tsx`

**Checkpoint**: Authenticated users can sign in and log their search work; unauthenticated users cannot.

---

## Phase 6: User Story 4 - Sign Out and Return to Login Landing (Priority: P2)

**Goal**: Allow authenticated users to sign out, terminating their session and returning to the login landing page.

**Independent Test**: Click Sign Out while logged in and verify return to the login landing page with no access to job-search entries afterward.

### Implementation for User Story 4

- [X] T012 [US4] Wire sign-out action in `src/components/Layout.tsx` and `src/App.tsx` to clear `Authentication Session.token` (per `data-model.md`) and return to the login landing page

**Checkpoint**: Sign-out cleanly terminates the session and restores the login landing gate.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: End-to-end validation, typechecking, and test updates

- [X] T013 [P] Update unit/integration tests for login landing gate and direct sign-up without email verification in `tests/`
- [X] T014 Run `npm run typecheck && npm test` and validate scenarios from `specs/004-login-landing-page/quickstart.md`

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** -> **Phase 2 (Foundational)** -> **Phase 3 (US1)** -> **Phase 4 (US2)** -> **Phase 5 (US3)** -> **Phase 6 (US4)** -> **Phase 7 (Polish)**
- Within Phase 4, `T006` (backend) and `T007` (frontend) can run in parallel (`[P]`).
- **MVP Scope**: Phase 1 + Phase 2 + Phase 3 (US1) + Phase 4 (US2) + Phase 5 (US3) delivers the complete login-gated landing page with direct sign-up and job-search logging.
