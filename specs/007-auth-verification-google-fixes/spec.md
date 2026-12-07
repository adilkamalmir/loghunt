# Feature Specification: Email Verification Fixes and Continue with Google

**Feature Branch**: `007-auth-verification-google-fixes`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "bug fixes: the link sent via on account creation does not open or verify the email. if a previously failed to verify acccount is used to create a new account the email is not sent. make 'continue with google work as well'"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Working Email Verification Link on Account Creation (Priority: P1)

A new user creates an account with their email address and password, receives the verification email, and clicks the verification link. The link opens a valid verification page without errors, confirms that their email address is verified, activates their account, and lets them proceed to sign in to the application.

**Why this priority**: Currently, the verification link sent during account creation fails with an invalid-mode error page and never verifies the user's email, completely blocking new email-based account activation.

**Independent Test**: Can be fully tested by creating a new account with an unused email address, opening the verification link from the received email, confirming no error page appears, and verifying that the account is marked active and can sign in.

**Acceptance Scenarios**:

1. **Given** a new user submits the account creation form with a valid email and password, **When** the system sends the verification email and the user opens the verification link, **Then** the link opens a valid verification view (not an error page), marks the user's email as verified, and activates the account.
2. **Given** the user's email verification succeeds, **When** the verification view completes, **Then** the user sees a clear confirmation message and a way to return to or continue into the application to sign in.
3. **Given** a user opens an expired, malformed, or already-used verification link, **When** the link is processed, **Then** the system displays a clear, user-friendly explanation and provides a way to request a new verification email or return to sign in.

---

### User Story 2 - Re-Sending Verification When Re-Registering an Unverified Account (Priority: P1)

A user who previously started creating an account with an email address—but never completed email verification—returns and attempts to create a new account using that same email address. Instead of silently failing to send a verification email, the system dispatches a fresh verification email to that address so the user can complete verification and activate their account.

**Why this priority**: Users who miss, lose, or encounter a broken verification email are permanently locked out if re-attempting account creation with the same email fails to send a new verification email.

**Independent Test**: Can be fully tested by creating an account without clicking the verification link, returning to the account creation form with the same email address, submitting again, and confirming that a new valid verification email is sent and can activate the account.

**Acceptance Scenarios**:

1. **Given** an email address is associated with a previously created but still unverified account, **When** a user submits the account creation form again with that same email address and a valid password, **Then** the system sends a fresh, working verification email to that address and informs the user to check their inbox.
2. **Given** a user receives the fresh verification email from a repeated registration attempt, **When** they open the new verification link, **Then** the account is verified and activated, and the user can sign in with the credentials from their latest registration submission.
3. **Given** an email address is already associated with an active, verified account, **When** someone submits the account creation form with that email address, **Then** the system does not overwrite or expose the existing verified account and prevents duplicate active accounts.

---

### User Story 3 - Working "Continue with Google" Authentication (Priority: P1)

A new or returning user chooses the "Continue with Google" option on the authentication screen. The system completes the Google sign-in flow, authenticates the user, and grants them access to the application without requiring a separate email verification link.

**Why this priority**: "Continue with Google" is presented as a primary authentication option alongside email/password sign-in; having it broken creates immediate user friction and blocks users who prefer federated sign-in.

**Independent Test**: Can be fully tested by selecting "Continue with Google" from the sign-in or account creation screen, completing Google authentication in a browser, and confirming the user lands inside the authenticated application.

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor is on the sign-in or account creation view, **When** they select "Continue with Google" and complete authentication with their Google account, **Then** they are signed in and directed to the authenticated application view.
2. **Given** a first-time user signs in via "Continue with Google", **When** Google authentication succeeds, **Then** their account is created in an active, verified state without requiring an additional email verification step.
3. **Given** a user starts "Continue with Google" and cancels, closes the prompt, or encounters an authentication denial, **When** control returns to the application, **Then** the loading state clears, the user remains on the authentication screen, and a clear, non-technical message is shown.

---

### Edge Cases

- What happens when a user clicks an older verification link after a newer verification link was sent for the same unverified email? Only the valid, active link should succeed; superseded or expired links should fail gracefully with a clear message and option to resend.
- What happens when a user submits "Create Account" multiple times in quick succession for the same unverified email? The system should handle repeated submissions gracefully without crashing or leaving the account in an inconsistent state, while preventing abuse (e.g., throttling excessive verification emails if needed with a clear notice).
- What happens if a user's browser blocks pop-ups during "Continue with Google"? The system should either support a fallback redirect flow or clearly inform the user why the sign-in prompt could not open and how to proceed.
- What happens if a user already has an account with the same email address created via email/password (verified or unverified) and then uses "Continue with Google"? The system must handle account association securely without granting unauthorized access to an unverified email/password account or creating conflicting duplicate accounts.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST generate valid, complete verification links on account creation that open a functional verification page and successfully verify the user's email address.
- **FR-002**: System MUST transition the user's account from an unverified (pending) state to an active (verified) state immediately upon successful processing of a valid verification link.
- **FR-003**: System MUST provide a clear confirmation and navigation path back to the application after email verification completes, as well as a clear error message and recovery option if a verification link is expired, invalid, or already used.
- **FR-004**: When a user submits account creation with an email address that already has an unverified (pending) account, the system MUST dispatch a fresh verification email to that address and allow the user to complete verification and sign in.
- **FR-005**: When re-registering an unverified email address, the system MUST ensure the user can sign in with the password from their latest successful registration submission once email verification is completed.
- **FR-006**: When a user submits account creation with an email address that already has a verified, active account, the system MUST protect the existing account from unauthorized modification or account-existence disclosure.
- **FR-007**: System MUST provide a working "Continue with Google" authentication flow from the sign-in and account creation interfaces.
- **FR-008**: Upon successful Google authentication, the system MUST create (if new) or retrieve (if existing) the user's active, verified account and establish an authenticated session in the application without requiring a separate email verification link.
- **FR-009**: If the "Continue with Google" flow is cancelled, blocked, or fails, the system MUST reset any pending UI loading state and display a clear, user-friendly error or cancellation message without disclosing internal diagnostics.

### Key Entities *(include if feature involves data)*

- **User Account**: Represents an individual user's identity, characterized by email address, verification status (unverified/pending vs. verified/active), authentication method(s) (email/password and/or Google), and session state.
- **Email Verification Request**: Represents a time-bound, single-use verification action tied to an unverified User Account's email address, with a valid link, expiration state, and completion status.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of verification links generated during account creation open without an invalid-mode or broken-link error and successfully verify the target email address when activated before expiration.
- **SC-002**: Users who re-submit account creation with a previously unverified email address receive a new verification email within 30 seconds and can complete verification and sign in on their first attempt.
- **SC-003**: Users can complete "Continue with Google" sign-in and enter the authenticated application in under 30 seconds without encountering dead buttons, stuck loading states, or unhandled errors.
- **SC-004**: 100% of cancelled or failed Google sign-in attempts return the user to a responsive authentication screen with a clear message and no unhandled application errors.

## Assumptions

- Existing email/password sign-in, password change, and government-style landing page features remain in place and are not altered beyond fixing the broken verification link, unverified re-registration email dispatch, and Google sign-in flows.
- When a user re-submits account creation for an already-unverified email address, updating the pending account's credentials to match the newly submitted password (while requiring email verification before activation) is the expected behavior so the user is not confused by an old forgotten password from a failed attempt.
- Google accounts provide a pre-verified email address from the identity provider, so no secondary email verification link is needed for users signing in via "Continue with Google".
- Users have internet connectivity and access to their email inbox (for email/password registration) or a valid Google account (for Google sign-in).
