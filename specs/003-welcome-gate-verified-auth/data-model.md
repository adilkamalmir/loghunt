# Data Model: Welcome Gate, Cloud-Only Access & Mandatory Email Verification

**Feature**: `003-welcome-gate-verified-auth` | **Date**: 2026-12-06

## 1. Frontend Authentication Gate State

| State | Condition | Rendered View | Allowed Actions |
|---|---|---|---|
| `checking_session` | `authClient.isCloudModeEnabled()` on boot while `/api/v1/auth/refresh` is in flight | Loading indicator inside civic `Layout` | Wait for session check |
| `unauthenticated` | `authUser === null` | `WelcomePage` + `AuthModal` (on demand) | Read overview/disclaimer, Sign In, Create Account, Verify Email, Magic Link, Password Reset, Google Sign-In, open EI Guide |
| `authenticated_claimant` | `authUser.roles.includes('claimant')` | `SummaryBar`, `EntryForm`, `EntryList` backed by `CloudApiEntryStore` | Full EI activity CRUD, Audit PDF/CSV Export, `1.0.0` Portable Backup, Account Drawer (Sign Out, Sign Out All, Delete Account) |
| `authenticated_admin_only` | `authUser.roles.includes('admin')` without `'claimant'` | `AdminPanel` | Redacted user role directory, PII-free security audit viewer, SHA-256 hash-chain verification |

## 2. Backend Account Activation Lifecycle (`identity-service`)

1. **`POST /api/v1/auth/register`**:
   - Precondition: `mailer.configured === true` and `emailVerificationRequired === true`.
   - Creates `UserAccount` with `emailVerified = false`, `status = 'pending_verification'`, `ConsentRecord` (`scope: 'cloud_ei_storage'`), and `AuthToken` (`purpose: 'email_verification'`, 24h TTL).
   - Dispatches verification email (`/?verifyEmailToken=<raw>`).
2. **`POST /api/v1/auth/login` (while `pending_verification`)**:
   - Rejected (`401` / non-enumerating or clear unverified denial per `FR-005`) — account cannot access any protected endpoint.
3. **`POST /api/v1/auth/verify-email`**:
   - Consumes single-use `email_verification` `AuthToken` (`consumed_at = NOW()`).
   - Updates `UserAccount`: `emailVerified = true`, `status = 'active'`.
4. **`POST /api/v1/auth/login` (after verification)**:
   - Succeeds, issues `HttpOnly` refresh cookie + 10m Ed25519 access token.
