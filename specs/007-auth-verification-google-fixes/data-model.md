# Data Model: Email Verification Fixes and Continue with Google

**Feature**: `007-auth-verification-google-fixes`  
**Date**: 2026-12-06

## Entities

### 1. UserAccount (`users` table / `UserAccountRecord`)
Represents a registered user identity in `identity-service`.

| Field | Type | Constraints / Notes |
|-------|------|---------------------|
| `id` | `UUID` | Primary key |
| `email` | `string` | Normalized lowercase, unique |
| `emailVerified` | `boolean` | `false` until email link verified or Google OIDC `email_verified=true` |
| `passwordHash` | `string \| null` | Argon2/scrypt hash for email/password accounts; `null` for Google-only accounts or cleared when an unverified account is claimed by Google OIDC |
| `googleSub` | `string \| null` | Unique Google OIDC subject identifier when linked |
| `roles` | `RoleName[]` | Default `['claimant']` |
| `status` | `'pending_verification' \| 'active' \| 'disabled'` | Transitions `pending_verification -> active` on verification or Google OIDC claim |
| `tokenVersion` | `number` | Incremented on password reset/revocation |

#### State Transitions
- **New Email Registration**: `-> pending_verification` (`emailVerified = false`, `passwordHash = <hash>`).
- **Re-Registration of Unverified Email**: Remains `pending_verification` (`emailVerified = false`), `passwordHash` updated to the newly submitted password hash, and a fresh `email_verification` token (or Identity Platform verification email) is dispatched.
- **Email Verification Link Activated**: `pending_verification -> active` (`emailVerified = true`).
- **Google OIDC Sign-In (New Email)**: `-> active` (`emailVerified = true`, `googleSub = <sub>`, `passwordHash = null`).
- **Google OIDC Sign-In (Existing Active Email)**: Links `googleSub = <sub>`, remains `active`.
- **Google OIDC Sign-In (Existing Unverified Email)**: Links `googleSub = <sub>`, clears unverified `passwordHash = null`, transitions `pending_verification -> active` (`emailVerified = true`).

---

### 2. AuthToken (`auth_tokens` table / `AuthTokenRecord`)
Represents single-use, time-bound opaque tokens hashed at rest (SHA-256).

| Field | Type | Constraints / Notes |
|-------|------|---------------------|
| `id` | `UUID` | Primary key |
| `userId` | `UUID` | Foreign key to `users.id` |
| `purpose` | `'email_verification' \| 'password_reset' \| 'oauth_exchange'` | Extended with `'oauth_exchange'` for single-use Google OAuth redirect handoff |
| `tokenHash` | `string` | SHA-256 hash of raw opaque token |
| `expiresAt` | `ISO-8601 timestamp` | `24h` for `email_verification`; `5m` for `oauth_exchange` |
| `consumedAt` | `ISO-8601 timestamp \| null` | Set atomically on first valid consumption; prevents replay |

#### Validation Rules
- `oauth_exchange` tokens MUST expire within 5 minutes and MUST be single-use (`consumedAt IS NULL AND expiresAt > NOW()`).
- `email_verification` tokens MUST remain single-use; re-sending or re-registering an unverified account issues a new token.
