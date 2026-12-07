# Quickstart Validation Guide: Email Verification Fixes and Continue with Google

**Feature**: `007-auth-verification-google-fixes`  
**Date**: 2026-12-06

## Prerequisites
- Node.js 22+ and npm dependencies installed (`npm install`).
- For Google OIDC local/production testing:
  - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` configured in `identity-service`.
  - Authorized redirect URI in Google Cloud Console matching `GOOGLE_REDIRECT_URI` (e.g., `http://localhost:8080/api/v1/auth/google/callback` locally, or `https://<api-gateway-host>/api/v1/auth/google/callback` in GCP).
- For Firebase Identity Platform email verification in GCP:
  - Ensure Firebase Console -> Authentication -> Templates -> Email address verification action URL is configured to `https://adilkamalmir.github.io/loghunt` (or a Web App `apiKey` is registered so `accounts:sendOobCode` does not emit an empty `apiKey=` parameter).

## Automated Validation Commands

1. **Typecheck across all workspaces**:
   ```bash
   npm run typecheck
   ```
2. **Unit & integration test suite (Vitest)**:
   ```bash
   npm test
   ```
   Expected: All existing tests plus new tests for:
   - Re-registering an unverified account dispatches a fresh verification email and updates pending credentials.
   - `GET /v1/auth/google/callback` redirects to `APP_BASE_URL` with a single-use `code` on success and `googleAuth=error` on cancellation/failure.
   - `POST /v1/auth/google/exchange` exchanges a valid code once, rejects replay/expired codes, and establishes a session.
   - `AuthModal` auto-verifies both `verifyEmailToken` and `oobCode` URL parameters.
3. **Frontend build**:
   ```bash
   npm run build
   ```

## End-to-End Manual Validation Scenarios

1. **Verification Link on Account Creation**:
   - Register a new account with an unused email.
   - Open the verification link from the email (or simulate `?verifyEmailToken=<token>` / `?oobCode=<code>`).
   - Confirm the app opens without any `"The selected page mode is invalid"` error, displays verification confirmation, and allows sign-in.
2. **Re-Registering an Unverified Account**:
   - Register `user@example.com` without clicking the verification link.
   - Submit the Create Account form again with `user@example.com` and a password.
   - Confirm a fresh verification email is sent, click the new link, and sign in successfully.
3. **Continue with Google**:
   - Click **Continue with Google** on the sign-in modal.
   - Complete Google sign-in and confirm redirect back to LogHunt with an active authenticated session.
   - Repeat and click **Cancel** on the Google consent screen; confirm redirect back to LogHunt with a clear cancellation notice and no stuck loading state.
