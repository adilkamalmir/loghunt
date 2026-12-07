# Data Model: Government-Style Landing Page and Verified Email Authentication

**Feature**: `006-gov-landing-verified-auth`  
**Date**: 2026-12-06

## Entities

### 1. User Account (`users` table in `identity-service`)

Represents a registered LogHunt account.

| Field | Type | Constraints / Validation | Notes |
|---|---|---|---|
| `id` | UUID | Primary key, generated on registration | Immutable subject identifier (`sub`) |
| `email` | String | Required, valid email format, normalized lowercase/trimmed, unique | Never logged in audit/application logs |
| `email_verified` | Boolean | Required, defaults to `false` on registration | Must be `true` before activation |
| `password_hash` | String | Non-reversible scrypt hash (`salt:derivedKey`), nullable only for legacy/OIDC | Updated on password change |
| `status` | Enum | `'pending_verification'` \| `'active'` \| `'suspended'` | Starts as `'pending_verification'` until email verified |
| `roles` | Array\<Role\> | Default `['claimant']` | Enforced via RBAC (`account:self`, etc.) |
| `token_version` | Integer | Default `1`, monotonically incremented on credential/session invalidation | Invalidates prior access tokens when incremented |
| `created_at` | Timestamp | UTC ISO-8601 | Set on registration |
| `updated_at` | Timestamp | UTC ISO-8601 | Updated on verification or password change |

**State Transitions**:
1. `Register (new email)` → `status = 'pending_verification'`, `email_verified = false`.
2. `Verify Email (valid token)` → `status = 'active'`, `email_verified = true`.
3. `Login attempt while status = 'pending_verification'` → Denied (`403` / verification required); state unchanged.
4. `Change Password (authenticated, valid currentPassword)` → `password_hash` updated; `status` remains `'active'`.

---

### 2. Email Verification Token (`auth_tokens` table in `identity-service`)

Represents a single-use, time-limited verification credential for activating a pending account.

| Field | Type | Constraints / Validation | Notes |
|---|---|---|---|
| `id` | UUID | Primary key | |
| `user_id` | UUID | Foreign key → `users.id` (cascade delete) | Owning account |
| `purpose` | Enum | `'email_verification'` (magic-link tokens removed/unused) | Scoped strictly to email verification |
| `token_hash` | String | SHA-256 hex digest of high-entropy opaque token, unique | Raw token is never stored |
| `expires_at` | Timestamp | 24 hours from creation | Expired tokens rejected |
| `consumed_at` | Timestamp | Nullable; set atomically upon verification | Prevents token reuse |
| `created_at` | Timestamp | UTC ISO-8601 | Used for resend rate limiting |

---

### 3. User Session (`sessions` table in `identity-service`)

Represents an authenticated session for an active user.

| Field | Type | Constraints / Validation | Notes |
|---|---|---|---|
| `id` | UUID | Primary key (`sid` claim) | |
| `user_id` | UUID | Foreign key → `users.id` (cascade delete) | |
| `refresh_token_hash` | String | SHA-256 hash of HttpOnly refresh cookie | Rotated on refresh |
| `expires_at` | Timestamp | Session expiry | |
| `revoked_at` | Timestamp | Nullable; set on logout, logout-all, or password change | |

---

### 4. Password Change Request (Transient Input Schema)

Validated at both UI and backend (`packages/contracts` Zod schema):

| Field | Type | Validation Rules |
|---|---|---|
| `currentPassword` | String | Required, non-empty, max 128 chars |
| `newPassword` | String | Required, min 12 chars, max 128 chars, must meet complexity rules and differ from `currentPassword` |
