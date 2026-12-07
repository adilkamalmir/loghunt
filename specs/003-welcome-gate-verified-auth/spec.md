# Feature Specification: Welcome Gate, Cloud-Only Access & Mandatory Email Verification

**Feature Branch**: `003-welcome-gate-verified-auth`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "lets now add a welcome page that is the first thing that opens, it tells a brief description of what this is (keep gov canada kind of styling), and has an option to login. users should only be able to start logging once logged in. remove refs of offline/local install. also email based account creation should be email verified before active."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Government-Styled Welcome Page & Authenticated Logging Gate (Priority: P1)

When an unauthenticated visitor opens LogHunt, the first screen presented is a clear, trustworthy Welcome Page styled with a Canadian civic aesthetic (high-contrast charcoal typography, crisp white surfaces, crimson accent rules, and an explicit non-affiliation disclaimer). The Welcome Page concisely explains what LogHunt is for—helping Service Canada Employment Insurance (EI) regular benefits claimants record qualifying job search efforts and export audit-ready documentation without ever collecting a Social Insurance Number (SIN)—and provides a prominent call to action to sign in or create an account. Visitors cannot access the activity logging form or workspace until they authenticate.

**Why this priority**: Enforces authenticated-only access as the default entry experience and gives claimants immediate clarity on the purpose, privacy posture, and sign-in requirement of the hosted application.

**Independent Test**: Open the application in a fresh browser session without an active session, verify the Welcome Page appears instead of the logging workspace, verify the Government of Canada-inspired visual styling and disclaimer are visible, verify no logging form or local/offline install messaging is shown, and sign in to confirm the logging workspace opens immediately upon authentication.

**Acceptance Scenarios**:

1. **Given** a visitor has no active authenticated session, **When** they open the application, **Then** they land on the Welcome Page displaying a concise description of LogHunt, a clear non-affiliation notice (not affiliated with Service Canada or the Government of Canada), and a prominent Sign In / Create Account action—with the job search logging workspace hidden.
2. **Given** an unauthenticated visitor is on the Welcome Page, **When** they complete sign-in (or account creation + verification + sign-in), **Then** they are transitioned into the authenticated EI job search logging workspace (or Admin Console for admin-only accounts).
3. **Given** an authenticated user signs out or their session expires, **When** the session ends, **Then** they are returned to the Welcome Page and cannot view or submit job search entries until signing in again.

---

### User Story 2 - Mandatory Email Verification Before Account Activation (Priority: P1)

When a user registers a new cloud account with an email address and password, the account remains in a pending, inactive state until the user verifies ownership of that email address via a single-use verification link or token. Attempting to sign in before completing email verification is rejected, and only verified accounts become active.

**Why this priority**: Prevents unverified or mistyped email addresses from activating accounts and ensures every email-based identity is proven before granting cloud access.

**Independent Test**: Register a new account with email, password, and explicit privacy consent; attempt to sign in immediately before verifying the email and confirm sign-in is blocked; complete verification using the issued verification token/link; then sign in successfully.

**Acceptance Scenarios**:

1. **Given** a new user submits valid email, password, and explicit privacy consent to create an account, **When** registration succeeds, **Then** the account is created in a pending verification state, a single-use verification email is dispatched, and the user is instructed to verify their email before signing in.
2. **Given** a newly registered user has not yet verified their email address, **When** they attempt to sign in with their email and password, **Then** sign-in is denied and they are prompted to complete email verification first.
3. **Given** a pending user submits a valid, unexpired email verification token, **When** verification completes, **Then** their account transitions to active and subsequent sign-in succeeds.
4. **Given** outbound email delivery is unavailable or misconfigured when a user attempts email registration, **When** the verification email cannot be dispatched, **Then** the system does not activate an unverified account and informs the user that email verification delivery is currently unavailable.

---

### User Story 3 - Removal of Offline, Local-Only & Local-Install References (Priority: P2)

Because LogHunt is now an authenticated cloud-hosted application, all user-facing references to local-only mode, offline logging/export mode, temporary browser memory mode, switching to local-only mode, and browser/app installation prompts are removed so users have a single, consistent mental model.

**Why this priority**: Eliminates contradictory messaging ("Local-Only & Private", "Offline Mode", "Switch to Local-Only Mode", installable offline app metadata) once logging requires an authenticated cloud account.

**Independent Test**: Inspect the Welcome Page, header, navigation, guidance drawer, account drawer, and application metadata; confirm no "Local-Only", "Offline Mode", "Temporary Memory Mode", "Switch to Local-Only Mode", or "Install" prompts/references appear.

**Acceptance Scenarios**:

1. **Given** a visitor is on the Welcome Page or signed into the workspace, **When** they view the header, banners, Account drawer, and EI Guide, **Then** no labels or instructions describe local-only storage, offline mode, or installing the app for offline use.
2. **Given** a user loses network connectivity while signed in, **When** they view the application or attempt to save an entry, **Then** the interface clearly indicates a connectivity issue with the cloud service (without claiming offline logging continues to work locally) and preserves unsaved form input until connectivity returns.

---

### Edge Cases

- **Unverified account re-registration or duplicate email**: Attempting to register with an email that is already pending or active does not leak account existence or bypass verification.
- **Expired or replayed verification token**: Submitting an expired or already-used verification token fails closed and keeps the account inactive until a valid verification succeeds.
- **Direct navigation / page reload while unauthenticated**: Reloading the page without a valid session always renders the Welcome Page and never flashes the logging form.
- **Admin-only authenticated user**: Signing in with an `admin`-only account transitions from the Welcome Page to the Privacy-Restricted Admin Console rather than the claimant logging form.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST display a Welcome Page as the default landing view whenever a visitor does not have an active authenticated session, presenting a brief, plain-language description of LogHunt, an explicit non-affiliation disclaimer, and a primary Sign In / Get Started action.
- **FR-002**: Welcome Page and global application shell MUST use a Government of Canada-inspired visual design language (clean white backgrounds, dark charcoal text, red/crimson civic accent bar, clear section hierarchy, and accessible contrast) while clearly stating LogHunt is an independent open-source utility not affiliated with Service Canada or the Government of Canada.
- **FR-003**: System MUST block access to the EI job search logging form, activity summary, entry list, and audit export tools until the user has authenticated; signing out MUST immediately return the user to the Welcome Page.
- **FR-004**: System MUST remove all user-facing references to local-only storage, offline logging/export mode, temporary memory fallback mode, switching to local-only mode, and offline/local app installation prompts or manifests.
- **FR-005**: System MUST require email verification before any newly created email+password account becomes active (`email_verified` MUST be `true` and status `active` before sign-in is permitted).
- **FR-006**: System MUST dispatch a single-use verification link/token upon email+password registration and MUST NOT auto-verify or activate email-registered accounts when email delivery is unconfigured or fails.
- **FR-007**: System MUST continue to enforce all existing privacy and security protections for authenticated users, including explicit unbundled consent, permanent SIN prohibition, defense-in-depth RBAC (`claimant` and privacy-restricted `admin`), and MSCA-ready Audit PDF/CSV & `1.0.0` backup downloads for authenticated claimants.

### Key Entities *(include if feature involves data)*

- **User Account**: Authenticated identity with verified email requirement (`emailVerified`, `status` transitioning from `pending_verification` to `active` only after verification), roles (`claimant`, `admin`), and consent record.
- **Auth Token**: Single-use, time-bounded verification or magic-link token bound to a user identity.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of unauthenticated page loads land on the Welcome Page with zero access to the job search logging form or entry list.
- **SC-002**: 100% of newly registered email+password accounts remain unable to sign in until email verification completes, and 100% can sign in immediately after verifying.
- **SC-003**: 0 user-facing occurrences of "Local-Only", "Offline Mode", "Switch to Local-Only", or offline/local install prompts remain in the rendered application.
- **SC-004**: Visitors can read the Welcome Page, initiate sign-in or account creation, verify their email, and reach the logging workspace in under 2 minutes.

## Assumptions

- **Cloud-First Authenticated Workspace**: Because the user explicitly requested removing offline/local install references and gating logging behind login, the application now operates exclusively in authenticated cloud mode rather than dual local-first/cloud mode.
- **Email Delivery Configuration**: Hosted deployments will configure an outbound SMTP provider (e.g., transactional email SMTP relay) so verification and magic-link emails are delivered reliably; local development continues to use Mailpit.
- **Existing Cloud & RBAC Infrastructure Reused**: This feature builds directly on the `002-cloud-rbac-persistence` microservices, RBAC, encryption, and audit trail.
