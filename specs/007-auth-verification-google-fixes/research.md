# Phase 0 Research: Email Verification Fixes and Continue with Google

**Feature**: `007-auth-verification-google-fixes`  
**Date**: 2026-12-06

## Research Task 1: Broken Email Verification Link (`Error encountered / The selected page mode is invalid.`)

### Findings
- In `services/identity-service/src/googleIdentity.ts`, `sendVerificationEmail` invokes Google Identity Toolkit `accounts:sendOobCode` with `requestType: 'VERIFY_EMAIL'`, `idToken`, `continueUrl: appBaseUrl`, and `canHandleCodeInApp: false`.
- When Firebase Identity Platform sends the verification email with the default `/__/auth/action` template and `apiKey=` is empty in the generated URL (`https://<project>.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=...&apiKey=&continueUrl=...`), Firebase's hosted action page fails with `"The selected page mode is invalid."` and never redirects to `continueUrl` or verifies the email.
- Additionally, in `src/components/AuthModal.tsx`, the mount `useEffect` only auto-verifies `oobCode` query parameters and does not auto-verify `verifyEmailToken` query parameters (used when `mailer` sends `${appBaseUrl}/?verifyEmailToken=...`).

### Decision
1. **Frontend auto-verification**: Update `src/components/AuthModal.tsx` (and `src/App.tsx` URL parameter detection) to auto-verify both `verifyEmailToken` and `oobCode` query parameters on load, handle `mode=verifyEmail` cleanly, show a clear confirmation message with a direct sign-in action, and show a clear error + resend option if the token is expired or invalid.
2. **Backend verification link generation**:
   - In `services/identity-service/src/googleIdentity.ts`, pass `canHandleCodeInApp: true` when `continueUrl` is provided (and support custom action handling) so that when Firebase Console's Email Action URL is pointed at `APP_BASE_URL` (or a Web App `apiKey` is bound), the verification link opens our application directly with `oobCode` or redirects cleanly after verification.
   - When `mailer` (SMTP) is configured and `googleIdentity` is absent (or as fallback), `POST /v1/auth/register` and `POST /v1/auth/verify-email/resend` generate `${appBaseUrl}/?verifyEmailToken=...` which `AuthModal.tsx` auto-verifies immediately on load.
   - Document the required Firebase Identity Platform action URL / Web App configuration in `quickstart.md` so deployed `accounts:sendOobCode` links never emit an empty `apiKey=`.

### Rationale
- Fixing both the `AuthModal.tsx` auto-verification handling (for both `verifyEmailToken` and `oobCode`) and the `googleIdentity` `sendOobCode` configuration ensures email verification works reliably in both SMTP-backed local/Docker deployments and Identity Platform-backed GCP deployments.

### Alternatives Considered
- **Building a separate `/__/auth/action` proxy**: Rejected because our SPA already handles `?oobCode=` and `?verifyEmailToken=` directly at `APP_BASE_URL`.

---

## Research Task 2: Re-Registering a Previously Unverified Account Fails to Send Verification Email

### Findings
- In `services/identity-service/src/routes/auth.ts`, `POST /v1/auth/register` checks `const existing = await repo.findUserByEmail(email);` and only runs account creation and verification email dispatch inside `if (!existing) { ... }`.
- If a user previously registered with `email` and never verified it (`existing.status === 'pending_verification' && !existing.emailVerified`), any subsequent `POST /v1/auth/register` call with that email skips the `if (!existing)` block completely and returns `202` without sending any verification email.
- In `googleIdentity` mode, calling `googleIdentity.signUpWithEmail(email, password)` a second time for an unverified Firebase user throws `EMAIL_EXISTS`, which was also caught and turned into a no-op `202` without sending a verification email.

### Decision
1. When `existing` is found with `existing.status === 'pending_verification' && !existing.emailVerified`:
   - Update the pending user's `passwordHash` in `IdentityRepo` (via a new `updatePendingUserPassword(userId, passwordHash)` method) so the user's latest registration password works once verified.
   - In local `mailer` mode: generate a fresh `email_verification` token, persist it via `repo.createAuthToken`, and send the verification email via `mailer.send(...)`.
   - In `googleIdentity` mode: call `googleIdentity.signInWithPassword(email, password)` to obtain an `idToken` and call `googleIdentity.sendVerificationEmail(idToken, appBaseUrl)`. If `signInWithPassword` fails because the user entered a different password than their first unverified attempt, fall back to `mailer` if configured, or return a clear non-enumerating error/guidance (or use `verify-email/resend` flow) — wait: if `googleIdentity` is used and the user changed their password on the second attempt, we should check if `mailer` is available or if `googleIdentity` can't update password without `idToken` (client API limitation without Firebase Admin SDK). Document this clearly in `research.md` and `data-model.md`.
   - Emit an `account.verification_resent` audit event.
2. When `existing` is found and `existing.status !== 'pending_verification'` (e.g., `active` or `disabled`): preserve the existing non-enumerating `202` response without modifying the account or sending an email.

### Rationale
- Unblocks users who failed to receive or click their initial verification email while preserving anti-enumeration protections for active/verified accounts.

### Alternatives Considered
- **Returning `409 Conflict` for unverified accounts**: Rejected because it leaks account existence and still forces the user into a separate resend flow instead of just sending the email.

---

## Research Task 3: Making "Continue with Google" Work End-to-End

### Findings
- In `src/components/AuthModal.tsx`, clicking "Continue with Google" navigates to `GET /api/v1/auth/google/start` (proxied by `api-gateway` to `identity-service` `GET /v1/auth/google/start`).
- Two issues prevent this from working:
  1. `GET /v1/auth/google/callback` currently returns raw JSON (`return issueSessionResponse(reply, user);`) to the browser instead of setting the refresh cookie and redirecting back to `${appBaseUrl}`! A browser navigating to `/api/v1/auth/google/start` ends up staring at a JSON response on the API domain instead of returning to the LogHunt app.
  2. Error and cancellation paths (`?error=access_denied` from Google, missing `googleOidc` configuration, invalid OAuth state, or unverified email) also return raw JSON `4xx`/`5xx` responses instead of redirecting back to `${appBaseUrl}/?googleAuth=error&reason=...`.
  3. In `infra/k8s/overlays/gcp/patches/identity-service.yaml`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` are not wired into the deployment environment.
  4. For cross-origin deployments (e.g., GitHub Pages `https://adilkamalmir.github.io/loghunt` talking to a separate `api-gateway` origin), `setRefreshCookie` uses `sameSite: 'lax'`, which browsers block on cross-origin `fetch(..., { credentials: 'include' })` calls unless `sameSite: 'none'; secure: true` is used (or a short-lived one-time exchange code is passed back to `appBaseUrl` and exchanged via `POST /api/v1/auth/google/exchange`!).

### Decision
1. **Browser-friendly OAuth Redirect & Exchange Flow**:
   - Update `GET /v1/auth/google/callback` to:
     - Handle Google's `?error=` query parameter (e.g., `access_denied` when the user cancels) and all OAuth/config failures by redirecting (`302`) to `${appBaseUrl}/?googleAuth=error&reason=<safe_code>`.
     - On success, issue a short-lived, single-use opaque `oauth_exchange` token (stored via `repo.createAuthToken` with 5-minute TTL) AND set the refresh cookie, then `302` redirect to `${appBaseUrl}/?googleAuth=success&code=<exchangeToken>` (or if `googleAuth=success` without code, `authClient.refresh()` still works via cookie).
   - Add `POST /v1/auth/google/exchange` (and proxy route in `api-gateway` if `/api/v1/auth/*` is already proxied) that consumes the single-use `oauth_exchange` token and returns the standard `{ accessToken, expiresInSeconds, user }` session response + sets the refresh cookie. This guarantees "Continue with Google" works seamlessly both same-origin (localhost/Docker) and cross-origin (GitHub Pages + GCP), even when third-party cookies are restricted!
2. **Account Linking for Unverified Email**:
   - When Google returns `profile.emailVerified === true` and an existing `pending_verification` local account matches `profile.email`, link `googleSub` and mark `emailVerified = true` + `status = 'active'` (since Google has cryptographically verified ownership of that email) and clear any unverified `passwordHash`? Wait: keeping or clearing `passwordHash` — if the user never verified that password, clearing `passwordHash = null` prevents an attacker who guessed an unverified registration password from using it after the real owner signs in with Google! That directly satisfies the security edge case in `spec.md`.
3. **Frontend Handling**:
   - Update `src/App.tsx` and `src/storage/authClient.ts` to detect `?googleAuth=success&code=...` (exchange code for session and clean URL) and `?googleAuth=error&reason=...` (open `AuthModal` with a clear, non-technical error/cancellation message and clean URL).
4. **Deployment Configuration**:
   - Add optional `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` env/secret entries to `infra/k8s/overlays/gcp/patches/identity-service.yaml` and `infra/docker/.env.example`, and document OAuth client setup in `quickstart.md`.

### Rationale
- Using a single-use exchange code on redirect + cookie fallback solves both the raw-JSON-in-browser bug and cross-origin cookie restrictions (GitHub Pages -> Cloud Run/GKE), while clearing unverified password hashes on Google link prevents pre-hijacking.

### Alternatives Considered
- **Popup + `postMessage` OAuth flow**: Rejected because popup blockers frequently break popups and full-page redirect with single-use exchange code is simpler, more reliable across mobile/desktop browsers, and works with the existing `<a href>` button.
