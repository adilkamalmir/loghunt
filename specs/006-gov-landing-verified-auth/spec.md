# Feature Specification: Government-Style Landing Page and Verified Email Authentication

**Feature Branch**: `006-gov-landing-verified-auth`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "make a landing page that works, it should have a welcome page which gives a gov canada style vibe, and also have a link to the source code for the app. it should have a login option, keep it simple (remove magic link) , users should be able to create accounts, sign in to those account, and change the password. the backend should be able to verify the email address before activing an account."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Civic-Style Welcome Landing Page with Source Code Link (Priority: P1)

A first-time or returning visitor arrives at the application's entry point and sees a functional, accessible welcome page designed with a clean, authoritative Canadian public-service aesthetic. The page clearly explains what LogHunt does (helping users track Employment Insurance job-search activities), includes a clear notice that it is an independent open-source tool and not an official Government of Canada service, provides a working link to the application's public source code repository, and presents a clear entry point to sign in or create an account.

**Why this priority**: The landing page is the primary entry point for every user; without a working welcome page, source code transparency link, and authentication entry point, users cannot discover or access the application.

**Independent Test**: Can be fully tested by visiting the application root as an unauthenticated visitor and verifying the welcome content, civic visual presentation, working source code link, and navigation to account sign-in and registration.

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor opens the application root, **When** the page loads, **Then** the visitor sees a structured, high-contrast welcome page in a Canadian public-service style explaining the purpose of LogHunt, along with a clear disclaimer of independence from the Government of Canada.
2. **Given** the visitor is on the welcome page, **When** they view the page header, body, or footer, **Then** they see a clearly labeled, working link to the application's source code repository that opens the repository when activated.
3. **Given** the visitor is on the welcome page, **When** they look for account access, **Then** they see clear options to sign in with an existing account or create a new account, and no magic-link login option is presented.

---

### User Story 2 - Account Creation with Pre-Activation Email Verification (Priority: P1)

A new user selects the option to create an account, provides their email address and a chosen password, and submits the registration form. The system creates the account in an unverified (inactive) state and sends a verification message to the provided email address. The user cannot sign in until they complete email verification, which activates the account.

**Why this priority**: Account creation and mandatory email verification before activation are core security and functional requirements; users cannot use authenticated features without a verified account.

**Independent Test**: Can be fully tested by registering a new email address, confirming that sign-in is blocked while the account is unverified, completing the email verification action, and confirming that the account becomes active.

**Acceptance Scenarios**:

1. **Given** a visitor is on the account creation form, **When** they submit a valid email address and a password meeting minimum security rules, **Then** the system registers the account in a pending (unverified) state, displays a confirmation message instructing them to verify their email, and dispatches a verification link to that email address.
2. **Given** a newly registered user has not yet verified their email address, **When** they attempt to sign in with their email and password, **Then** the system denies access, informs them that email verification is required before the account is activated, and offers an option to resend the verification email.
3. **Given** a user has an unverified account and activates a valid, unexpired verification link sent to their email, **When** the verification is processed, **Then** the system marks the email as verified, activates the account, and allows the user to sign in.
4. **Given** a visitor attempts to register with an email address that is already registered, **When** they submit the form, **Then** the system handles the request without exposing whether the account exists to unauthorized parties and prevents duplicate active accounts for the same email.

---

### User Story 3 - Simple Email and Password Sign-In (Priority: P1)

An active, email-verified user visits the sign-in page, enters their email address and password, and signs in to access the application. Passwordless magic-link login is not offered, keeping the sign-in experience simple and predictable.

**Why this priority**: Signing in is the primary returning-user workflow and is required to access the protected application and account management features.

**Independent Test**: Can be fully tested by signing in with an active verified account's email and password and verifying access to the authenticated view, as well as testing invalid credentials.

**Acceptance Scenarios**:

1. **Given** an active user with a verified email address is on the sign-in page, **When** they enter their correct email and password and submit, **Then** they are authenticated and directed into the application.
2. **Given** a user is on the sign-in page, **When** they enter an incorrect email or incorrect password, **Then** the system denies access and displays a clear, generic error message without revealing which field was incorrect or whether the email is registered.
3. **Given** an authenticated user is inside the application, **When** they choose to sign out, **Then** their session ends and they are returned to the public welcome/sign-in state.

---

### User Story 4 - Authenticated Password Change (Priority: P2)

A signed-in user wants to update their account password. From their account settings, they enter their current password along with a new password and confirmation. After validating the current password and the new password's strength rules, the system updates the user's password so future sign-ins require the new password.

**Why this priority**: Password management is explicitly required for account security and maintenance, while depending on sign-in (P1) being in place first.

**Independent Test**: Can be fully tested by signing in, changing the password with valid current and new passwords, signing out, and verifying that the old password is rejected and the new password succeeds.

**Acceptance Scenarios**:

1. **Given** a user is signed in and navigates to the password-change option, **When** they enter their correct current password and a valid new password (confirmed to match), **Then** the system updates their password and confirms the change.
2. **Given** a signed-in user attempts to change their password, **When** they enter an incorrect current password or a new password that does not meet complexity/confirmation rules, **Then** the system rejects the change with a clear validation message and keeps the existing password unchanged.
3. **Given** a user has successfully changed their password, **When** they sign out and attempt to sign in again, **Then** the previous password is rejected and the new password grants access.

---

### Edge Cases

- What happens when a user clicks an expired or already-used email verification link? The system rejects the token, keeps the account inactive if still unverified, and provides a clear message with an option to request a new verification email.
- What happens when a user requests multiple verification email resends in quick succession? The system rate-limits resend requests and invalidates or supersedes prior tokens appropriately so only valid tokens can activate the account.
- What happens when a visitor submits malformed email addresses, empty fields, or passwords shorter than the minimum length? The system rejects the submission before account creation or authentication and presents accessible, field-level validation guidance.
- What happens when an unauthenticated user tries to access protected application views or the password-change screen directly? The system denies access and redirects or prompts them to sign in.
- What happens when a user enters a new password identical to their current password during a password change? The system either rejects it with guidance to choose a different password or handles it consistently according to password policy without corrupting credentials.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The application MUST present a functional public welcome/landing page as its default entry point for unauthenticated visitors.
- **FR-002**: The welcome page MUST adopt a clean, accessible, high-contrast Canadian public-service visual style (structured layout, plain-language headings, clear typography, and high-contrast interactive controls) while explicitly stating that LogHunt is an independent open-source tool and not an official Government of Canada website.
- **FR-003**: The welcome page MUST include a visible, working link to the application's public source code repository.
- **FR-004**: The landing and authentication experience MUST provide simple email-and-password sign-in and account registration options and MUST NOT include passwordless magic-link authentication.
- **FR-005**: Visitors MUST be able to create a new account by providing a valid email address and a password that meets defined minimum security requirements.
- **FR-006**: Newly created accounts MUST remain in an inactive/unverified state until the user's email address is verified.
- **FR-007**: Upon account registration, the backend MUST generate a single-use, time-limited verification credential and send a verification message to the user's submitted email address.
- **FR-008**: The backend MUST verify the submitted verification credential before transitioning an account from unverified to active status, and MUST reject expired, invalid, or already-used verification credentials.
- **FR-009**: Users with unverified accounts MUST be prevented from signing in to protected application features and MUST be able to request a new verification email (subject to abuse/rate limits).
- **FR-010**: Active, verified users MUST be able to sign in using their email address and password, and sign out to terminate their session.
- **FR-011**: Authentication failures (unknown email or wrong password) MUST fail closed with generic, non-enumerating error messages that do not disclose whether an email address is registered, and MUST never expose secrets, tokens, or internal errors.
- **FR-012**: Signed-in users MUST be able to change their password by providing their current password and a valid new password with confirmation.
- **FR-013**: All user-submitted inputs (email addresses, passwords, verification tokens) MUST be strictly validated for format, length, and required fields at both the user interface and backend boundaries.
- **FR-014**: The authentication system MUST collect only the minimum personal data required for account access (email address and password credential) and MUST NEVER request or store Social Insurance Numbers (SIN).

### Key Entities

- **User Account**: Represents a registered user with a unique normalized email address, password credential (stored securely in non-reversible form), account status (`pending_verification` or `active`), and creation/verification timestamps.
- **Email Verification Token**: Represents a time-limited, single-use verification credential associated with a User Account, tracking expiration time and consumption state so an email address can be verified before activation.
- **User Session**: Represents an authenticated session for an active User Account, enabling access to protected application features and password management until sign-out or expiration.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of unauthenticated visitors arriving at the application root see a working welcome page with a Canadian public-service visual style, an independence disclaimer, a working link to the source code repository, and email/password sign-in and registration options (with zero magic-link options).
- **SC-002**: New users can complete account registration and trigger email verification in under 2 minutes.
- **SC-003**: 100% of sign-in attempts against unverified accounts are denied until email verification completes.
- **SC-004**: 95% of users with a valid verification link activate their account and complete their first sign-in on the first attempt.
- **SC-005**: Signed-in users can complete a password change in under 1 minute, with the old password immediately invalidated for subsequent sign-ins.
- **SC-006**: All authentication, registration, verification, and password-change forms meet standard web accessibility expectations for keyboard navigation, clear labels, and non-enumerating error feedback.

## Assumptions

- **Target Users**: Users have access to a personal email inbox capable of receiving verification messages to activate their account.
- **Source Code Link**: The source code link points to the public LogHunt repository (`https://github.com/adilkamalmir/loghunt`).
- **Scope Boundary — Magic Link Removal**: Any prior or alternative passwordless magic-link authentication flow is excluded; email and password is the sole authentication mechanism for this feature.
- **Scope Boundary — Password Reset**: Unauthenticated "forgot password" recovery via email is not part of this initial scope unless added in a separate feature; password changes are performed by authenticated users who know their current password.
- **Visual Style**: "Gov Canada style vibe" refers to clean, accessible, high-contrast civic web aesthetics (e.g., structured header/footer, official-feeling neutral palette with crisp accent, plain-language copy) while avoiding unauthorized use of official Government of Canada trademarks/wordmarks by including a clear independence notice.
- **Language**: Initial copy is in English with plain-language clarity; bilingual (English/French) toggle can be added as a future enhancement if needed.
