# Tasks: Welcome Gate, Cloud-Only Access & Mandatory Email Verification

**Input**: Design documents from `/specs/003-welcome-gate-verified-auth/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/welcome-and-auth-ui-contract.md`, `quickstart.md`

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., `US1`, `US2`, `US3`)

---

## Phase 1: Setup (Remove Offline / Install Infrastructure)

**Purpose**: Remove browser installability / offline service worker configuration per `FR-004`.

- [X] T001 Remove `VitePWA` plugin and offline precache manifest generation from `vite.config.ts` and remove any offline/install meta tags in `index.html`

---

## Phase 2: User Story 1 - Government-Styled Welcome Page & Authenticated Logging Gate (Priority: P1) 🎯 MVP

**Goal**: Present a Government of Canada-inspired Welcome Page as the first screen for unauthenticated visitors and block access to logging, summary, and export tools until signed in.

**Independent Test**: Open `/` without an active session; verify `WelcomePage` renders with Gov-Canada styling, brief description, non-affiliation disclaimer, and Sign In CTA while logging/export UI is hidden; sign in and verify the workspace opens; sign out and verify immediate return to `WelcomePage`.

- [X] T002 [P] [US1] Create `WelcomePage` component with Government of Canada-inspired civic styling (charcoal typography, crimson accent bar, clear EI log overview, zero-SIN privacy summary, independent non-affiliation disclaimer, and prominent Sign In / Create Account button) in `src/components/WelcomePage.tsx` per `specs/003-welcome-gate-verified-auth/contracts/welcome-and-auth-ui-contract.md`
- [X] T003 [US1] Update `Layout` in `src/components/Layout.tsx` with Government of Canada-inspired header styling (crimson top accent bar, `EI Job Search Record` subtitle, Sign In button when unauthenticated, and hiding `Audit Export` / `Backup & Restore` when unauthenticated)
- [X] T004 [US1] Gate the EI logging workspace (`SummaryBar`, `EntryForm`, `EntryList`, `AuditExportModal`, `BackupPanel`) behind `authUser !== null` in `src/App.tsx` (rendering `WelcomePage` whenever unauthenticated, preserving `storeOverride` only for explicit unit/component test harnesses, and returning to `WelcomePage` on sign-out or account deletion) per `specs/003-welcome-gate-verified-auth/data-model.md`

**Checkpoint**: Unauthenticated visitors see only the Welcome Page + Sign In / EI Guide; authenticated users access the full cloud workspace.

---

## Phase 3: User Story 2 - Mandatory Email Verification Before Account Activation (Priority: P1)

**Goal**: Require email verification before any newly registered email+password account becomes active (`emailVerified: true`, `status: 'active'`), and surface clear verification flows in the UI and deployment config.

**Independent Test**: Register with email, password, and consent; confirm account stays `pending_verification` and sign-in is rejected before verifying; verify using the issued token/link; confirm sign-in succeeds and opens the logging workspace.

- [X] T005 [P] [US2] Enforce `emailVerificationRequired = true` by default in `services/identity-service/src/server.ts` and `services/identity-service/src/routes/auth.ts` so `UserAccount.emailVerified` and `UserAccount.status` remain `false` / `'pending_verification'` until `AuthToken` (`email_verification`) is consumed per `specs/003-welcome-gate-verified-auth/data-model.md`
- [X] T006 [P] [US2] Remove `EMAIL_VERIFICATION_REQUIRED: "false"` from `infra/k8s/overlays/gcp/patches/identity-service.yaml` and update `docs/runbooks/gcp-gcloud-deployment.md` to document configuring an authenticated SMTP relay (`MAILER_MODE=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`)
- [X] T007 [US2] Update `src/components/AuthModal.tsx` to detect `?verifyEmailToken=`, `?magicToken=`, and `?resetToken=` query parameters on load (auto-opening the matching tab with token prefilled) and guide newly registered users through mandatory email verification before sign-in

**Checkpoint**: Email+password registration always requires email verification before login succeeds.

---

## Phase 4: User Story 3 - Removal of Offline, Local-Only & Local-Install References (Priority: P2)

**Goal**: Remove all user-facing references to local-only mode, offline mode, temporary memory mode, switching to local-only mode, and local/offline installation.

**Independent Test**: Inspect rendered Welcome Page, header, Account drawer, EI Guide, and network-error messages; confirm zero occurrences of `"Local-Only"`, `"Offline Mode"`, `"Temporary Memory Mode"`, or `"Switch to Local-Only Mode"`.

- [X] T008 [P] [US3] Remove `"Local-Only & Private"`, `"Temporary Memory Mode"`, and `"Offline Mode"` banners from `src/components/Layout.tsx`, replacing the offline banner with a cloud connectivity warning (`Connection Lost: Unable to reach Cloud Sync...`)
- [X] T009 [P] [US3] Remove `"Local-Only (IndexedDB)"` and `"Switch to Local-Only Mode"` options from `src/components/AccountDrawer.tsx` and update `src/components/EntryForm.tsx` cloud save error copy to remove local-only mode references

**Checkpoint**: UI copy and flows consistently reflect authenticated cloud-only usage.

---

## Phase 5: Polish, Tests & Verification

**Purpose**: Update automated tests to cover the Welcome Gate, mandatory email verification, and removal of offline/local-only copy, then run full verification.

- [X] T010 [P] Update `tests/e2e/us1-daily-logging.spec.ts`, `tests/e2e/us2-audit-export.spec.ts`, `tests/e2e/us3-portable-backup.spec.ts`, `tests/e2e/us4-guidance-mobile-offline.spec.ts`, and `tests/e2e/v2-cloud-rbac.spec.ts` (or consolidate E2E coverage) to verify the Welcome Page gate, authenticated-only logging, absence of local-only/offline/install UI, and mandatory email verification
- [X] T011 Run `npm run typecheck && npm run test && npm run build && npm run test:e2e` and `kubectl kustomize infra/k8s/overlays/gcp` to verify all unit, integration, build, and E2E checks pass

---

## Dependencies & Execution Order

- **Phase 1 (`T001`)**: Independent; can run immediately.
- **Phase 2 (`T002` → `T003` → `T004`)**: `T002` parallelizable with `T001`/`T005`/`T006`; `T003` and `T004` integrate `WelcomePage` and the auth gate.
- **Phase 3 (`T005`, `T006`, `T007`)**: Parallelizable across `identity-service`, K8s/docs, and `AuthModal`.
- **Phase 4 (`T008`, `T009`)**: Parallelizable across `Layout.tsx`, `AccountDrawer.tsx`, and `EntryForm.tsx` (coordinate `Layout.tsx` with `T003`).
- **Phase 5 (`T010` → `T011`)**: Runs after Phases 1–4.
