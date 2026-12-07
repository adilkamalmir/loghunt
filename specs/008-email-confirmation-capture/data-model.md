# Data Model: Email Confirmation Forwarding

**Feature**: `008-email-confirmation-capture` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

## Entities & Service Ownership

### 1. `ForwardingAlias` (Owned by `identity-service`)
Stored in `identity-service` PostgreSQL database (`forwarding_aliases` table).

| Field | Type | Required | Constraints / Validation |
|-------|------|----------|--------------------------|
| `id` | `UUID` | Yes | Primary key |
| `userId` | `UUID` | Yes | Foreign key to `users.id`; unique active alias per user |
| `aliasToken` | `string` | Yes | Cryptographically random URL/email-safe local-part token (e.g., 24+ bytes base64url, `loghunt+<token>@...`); indexed unique |
| `status` | `"active" \| "revoked"` | Yes | Only `"active"` aliases accept inbound mail |
| `createdAt` | `timestamp` (UTC) | Yes | Immutable |
| `revokedAt` | `timestamp \| null` | No | Set when rotated or disabled |

**State Transitions**:
- `enable`: Creates a new `"active"` `ForwardingAlias` if none exists.
- `rotate`: Marks current `"active"` alias as `"revoked"` (`revokedAt = now()`) and creates a new `"active"` alias in one transaction.
- `disable`: Marks current `"active"` alias as `"revoked"` (`revokedAt = now()`).

---

### 2. `StagedEmailDraft` (Owned by `records-service`)
Stored in `records-service` PostgreSQL database (`staged_email_drafts` table). Sensitive text fields (`organization`, `position`, `contactInfo`, `jobUrl`, `notes`) are encrypted at rest with AES-256-GCM using `fieldCrypto.ts`, matching `JobSearchEntry`. **Zero raw email bodies, headers, or attachments are ever stored.**

| Field | Type | Required | Constraints / Validation |
|-------|------|----------|--------------------------|
| `id` | `UUID` | Yes | Primary key |
| `userId` | `UUID` | Yes | Partitioned by authenticated subject; max 50 pending drafts per user |
| `activityDate` | `string` (`YYYY-MM-DD`) | Yes | Valid calendar date `>= 2000-01-01`, `<= current local date` |
| `organization` | `string` | No | Trimmed, max 150 chars, SIN-checked/redacted |
| `position` | `string` | No | Trimmed, max 150 chars, SIN-checked/redacted |
| `contactMethod` | `ContactMethod` | Yes | Allow-listed enum (defaults to `"online_portal"` or `"email"`) |
| `outcome` | `ActivityOutcome` | Yes | Allow-listed enum (defaults to `"submitted"`) |
| `jobUrl` | `string` | No | Trimmed, max 500 chars, strictly `http:` or `https:`, SIN-checked/redacted |
| `contactInfo` | `string` | No | Trimmed, max 200 chars, SIN-checked/redacted |
| `notes` | `string` | No | Trimmed, max 1,000 chars, SIN-checked/redacted |
| `duplicateWarning` | `boolean` | Yes | `true` if `(organization, position, activityDate)` matches an existing `JobSearchEntry` |
| `sinRedactedWarning` | `boolean` | Yes | `true` if any extracted field matched the 9-digit SIN regex and was stripped/redacted |
| `missingFields` | `string[]` | Yes | Allow-listed list of missing required fields (e.g., `["organization", "position"]`) |
| `createdAt` | `timestamp` (UTC) | Yes | Creation timestamp |
| `expiresAt` | `timestamp` (UTC) | Yes | `createdAt + 30 days`; expired drafts are purged and excluded from queries |

**State Transitions & Bounds**:
- **Auto-log path**: When `missingFields.length === 0`, `duplicateWarning === false`, and `sinRedactedWarning === false`, `records-service` creates a `JobSearchEntry` directly without creating a `StagedEmailDraft`.
- **Stage path**: Otherwise, `records-service` inserts a `StagedEmailDraft`. If the user already has 50 active (non-expired) staged drafts, the oldest draft is evicted or the new inbound draft is rejected per queue policy (FIFO eviction or 429/422; FIFO eviction keeps latest applications accessible).
- **Confirm**: Claimant submits reviewed/edited fields → validated against `JobSearchEntry` schema + SIN check → creates `JobSearchEntry` and deletes the `StagedEmailDraft` atomically.
- **Dismiss**: Claimant deletes the `StagedEmailDraft` without creating a `JobSearchEntry`.

---

### 3. `InboundEmailPayload` (Transient — Never Persisted)
Validated at `api-gateway` (`POST /v2/inbound/email`) and discarded immediately after `records-service` completes extraction.

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `recipientAlias` | `string` | Yes | Extracted local-part token; max 128 chars |
| `senderEmail` | `string` | Yes | Normalized lowercase email; max 254 chars |
| `spfPass` | `boolean` | Yes | Must be `true` |
| `dkimPass` | `boolean` | Yes | Must be `true` |
| `subject` | `string` | No | Max 500 chars |
| `receivedAt` | `string` (ISO 8601) | Yes | Valid timestamp |
| `textBody` | `string` | Conditional | Plain text body (at least one of `textBody`/`htmlBody` required) |
| `htmlBody` | `string` | Conditional | Sanitized/stripped to plain text in memory; total raw request size `<= 1 MB (1,048,576 bytes)`; attachments dropped |
