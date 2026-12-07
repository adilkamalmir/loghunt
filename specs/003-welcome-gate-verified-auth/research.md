# Research: Welcome Gate, Cloud-Only Access & Mandatory Email Verification

**Feature**: `003-welcome-gate-verified-auth` | **Date**: 2026-12-06

## 1. Welcome Page & Government of Canada-Inspired Civic Styling
- **Decision**: Render a dedicated `WelcomePage` component (`src/components/WelcomePage.tsx`) inside `Layout` whenever `!authUser` (and no `storeOverride` test harness is injected, or when unauthenticated in cloud-first mode). Style with a Canadian civic aesthetic: crisp white cards, `#26374A` / slate-900 charcoal headings, `#AF3C43` / `#D80621` crimson accent bar, clear two-column summary of EI qualifying activity logging + MSCA-ready exports, and a prominent non-affiliation banner ("Independent open-source utility — not affiliated with Service Canada or the Government of Canada").
- **Rationale**: Immediately communicates trustworthiness, purpose, zero-SIN privacy posture, and sign-in requirement on first load without cluttering the screen with an inaccessible logging form.
- **Alternatives considered**: Rendering a blurred/disabled logging form behind a modal overlay. Rejected because hiding the workspace completely behind the Welcome Page guarantees zero unintended access or flash of logging UI (`SC-001`).

## 2. Removal of Offline, Local-Only & PWA Install Flows
- **Decision**:
  - Remove `VitePWA(...)` plugin and offline precache manifest generation from `vite.config.ts` so browsers never show "Install App" / offline-install prompts.
  - Remove `"Local-Only & Private"`, `"Temporary Memory Mode"`, and `"Offline Mode"` banners from `src/components/Layout.tsx`. Replace the offline banner with a concise cloud connectivity warning (`"Connection Lost: Unable to reach Cloud Sync. Check your internet connection before saving."`) when `!navigator.onLine`.
  - Remove `"Switch to Local-Only Mode"` and `"Local-Only (IndexedDB)"` labels from `src/components/AccountDrawer.tsx` (retaining `"Migrate Local Entries to Cloud"` only if legacy IndexedDB entries exist on the user's device, or keeping portable `1.0.0` JSON import/export in `BackupPanel` for 6-year retention).
  - Update `src/components/EntryForm.tsx` error copy to remove local-only fallback references.
  - Update `src/App.tsx` so unauthenticated sessions never initialize `IndexedDbEntryStore` as an active logging workspace; only after `authClient` authenticates a `claimant` user does `App` activate `CloudApiEntryStore`. (Keep `storeOverride` prop support strictly for isolated unit/component tests.)
- **Rationale**: Eliminates contradictory local/offline messaging and enforces authenticated cloud-only logging (`FR-003`, `FR-004`).

## 3. Mandatory Email Verification Before Activation
- **Decision**:
  - Enforce `emailVerificationRequired = true` by default in `services/identity-service/src/routes/auth.ts` and `services/identity-service/src/server.ts`, removing any auto-verification bypass (`EMAIL_VERIFICATION_REQUIRED=false`) from `infra/k8s/overlays/gcp/patches/identity-service.yaml`.
  - `POST /v1/auth/register` always creates new email+password accounts with `emailVerified: false`, `status: 'pending_verification'`, issues a single-use `email_verification` token, and dispatches the verification email via `mailer.send(...)`.
  - If `mailer.configured === false` or SMTP delivery fails, `register` fails closed (`503 email_not_configured` / `email_delivery_failed`) without activating the account.
  - `POST /v1/auth/login` continues to reject `status !== 'active'` or `!emailVerified` accounts cleanly.
  - Note on GKE deployment: For email verification and magic links to work on GKE, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and `MAILER_MODE=smtp` must be configured in GKE (via Secret Manager / `loghunt-gcp-secrets`).
- **Rationale**: Satisfies `FR-005` and `FR-006` with zero unverified-account activation paths.
