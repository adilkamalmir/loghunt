# API & UI Contracts: Email Verification Fixes and Continue with Google

**Feature**: `007-auth-verification-google-fixes`  
**Date**: 2026-12-06

## 1. `POST /api/v1/auth/register` (Updated Behavior)

- **Request**: `{ email: string, password: string, consentPolicyVersion: string }`
- **Behavior when `email` does not exist**:
  - Creates user in `pending_verification` state and dispatches verification email.
  - Returns `202 Accepted` `{ accepted: true, autoVerified: false, message }`.
- **Behavior when `email` exists with `status === 'pending_verification' && !emailVerified`**:
  - Updates `passwordHash` to the newly submitted password's hash.
  - Dispatches a fresh verification email (via `mailer` or `googleIdentity`).
  - Emits `account.verification_resent` audit event.
  - Returns `202 Accepted` `{ accepted: true, autoVerified: false, message }`.
- **Behavior when `email` exists with `status !== 'pending_verification'`**:
  - Does NOT modify the account or send a verification email.
  - Returns `202 Accepted` `{ accepted: true, autoVerified: false, message }` (non-enumerating).

## 2. `POST /api/v1/auth/verify-email` (Existing Endpoint, Enhanced Link Handling)

- **Request**: `{ token: string }` (accepts either local `verifyEmailToken` or Identity Platform `oobCode`).
- **Response (`200 OK`)**: `{ verified: true }`.
- **Error (`400 Bad Request`)**: `{ error: 'Verification link is invalid or expired.', code: 'invalid_token', correlationId }`.
- **Frontend URL Contract**:
  - Visiting `${APP_BASE_URL}/?verifyEmailToken=<token>` or `${APP_BASE_URL}/?oobCode=<code>` (with optional `mode=verifyEmail`) automatically triggers `POST /api/v1/auth/verify-email` on load, displays verification confirmation + Sign In button, and clears query parameters from browser history.

## 3. `GET /api/v1/auth/google/start`

- **Behavior**:
  - If Google OIDC is configured (`GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`): sets `HttpOnly` OAuth state cookie (`state`, `codeVerifier`) and redirects (`302`) to Google's OAuth2 authorization endpoint.
  - If Google OIDC is not configured: redirects (`302`) to `${APP_BASE_URL}/?googleAuth=error&reason=not_configured` (instead of rendering raw JSON in the browser).

## 4. `GET /api/v1/auth/google/callback` (Updated Behavior)

- **Behavior on Error / User Cancellation**:
  - If Google returns `?error=access_denied` (or any `?error=`), or if state/cookie validation or token verification fails, or if `email_verified` is false or account is disabled:
  - Redirects (`302`) to `${APP_BASE_URL}/?googleAuth=error&reason=<safe_reason_code>` (e.g., `cancelled`, `invalid_state`, `oauth_failed`, `email_not_verified`, `account_disabled`, `not_configured`).
- **Behavior on Success**:
  - Creates or links active user account (`emailVerified = true`, `googleSub = profile.sub`; if linking an unverified account, clears unverified `passwordHash`).
  - Generates a single-use `oauth_exchange` token (5-minute TTL) stored in `auth_tokens`.
  - Also sets the `HttpOnly` refresh session cookie.
  - Redirects (`302`) to `${APP_BASE_URL}/?googleAuth=success&code=<raw_exchange_token>`.

## 5. `POST /api/v1/auth/google/exchange` (New Endpoint)

- **Request**: `{ code: string }`
- **Validation**: `code` non-empty string, validated with Zod.
- **Behavior**:
  - Atomically consumes `oauth_exchange` token from `auth_tokens`.
  - Verifies associated user exists and `status === 'active'`.
  - Sets `HttpOnly` refresh cookie and returns `200 OK` `{ accessToken, expiresInSeconds, user }`.
- **Error (`400` / `401`)**: `{ error: 'Google sign-in session expired or is invalid. Please try again.', code: 'invalid_exchange_code', correlationId }`.
- **Frontend URL Contract**:
  - On load, `App.tsx` checks `?googleAuth=success&code=...` -> calls `authClient.exchangeGoogleCode(code)` -> activates authenticated session and cleans URL.
  - On `?googleAuth=error&reason=...` -> opens `AuthModal` with a user-friendly error/cancellation banner and cleans URL.
