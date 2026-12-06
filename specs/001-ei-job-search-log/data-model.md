# Data Model: Local-First Service Canada EI Job Search Log

**Feature**: `001-ei-job-search-log` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

## Enumerations (Allow-Listed Values)

### `ActivityCategory`
Matches Service Canada's published "reasonable and customary efforts" taxonomy (FR-002):

| Code | Display Label | Employer Required? | Position Required? |
|------|---------------|--------------------|--------------------|
| `job_application` | Job Application | Yes | Yes |
| `employer_contact` | Contacting a Prospective Employer | Yes | Yes |
| `interview_evaluation` | Interview / Competency Evaluation | Yes | Yes |
| `networking` | Networking | No (Org / Contact / Topic) | No |
| `job_fair_workshop` | Job Fair / Workshop / Employment Event | No (Host / Event Name) | No |
| `job_bank_registration` | Registering with Job Bank / Job Board / Agency | No (Platform / Agency) | No |
| `resume_cover_letter` | Preparing Resume / Cover Letter | No (Focus / Target Role) | No |
| `assessing_opportunities` | Assessing Employment Opportunities | No (Platform / Sector) | No |

### `ContactMethod`
Allow-listed channels (FR-003):
- `online_portal` — Online Portal (e.g., Indeed, LinkedIn)
- `company_website` — Company Website
- `job_bank` — Government of Canada Job Bank
- `email` — Email
- `in_person` — In-Person
- `phone` — Phone
- `video_call` — Video Call
- `self_directed` — Self-Directed
- `other` — Other (uses optional `contactMethodDetail` short label, max 60 chars)

### `ActivityOutcome`
Allow-listed statuses (FR-003):
- `submitted` — Submitted / Applied
- `waiting` — Waiting for Response
- `follow_up_needed` — Follow-Up Needed
- `interview_scheduled` — Interview Scheduled
- `completed` — Completed
- `offer_received` — Offer Received
- `not_selected` — Position Filled / Not Selected
- `no_response` — No Response

---

## Entities

### 1. `JobSearchEntry`
Stored in IndexedDB object store `entries` (primary key: `id`, secondary index: `by_date` on `activityDate`).

| Field | Type | Required | Validation Rules |
|-------|------|----------|------------------|
| `id` | `string` (UUID v4) | Yes | Generated via `crypto.randomUUID()`, immutable after creation |
| `activityDate` | `string` (`YYYY-MM-DD`) | Yes | Valid calendar date, `>= 2000-01-01`, `<= current local date` (no future dates) |
| `category` | `ActivityCategory` | Yes | Must be in `ActivityCategory` allow-list |
| `organization` | `string` | Conditional | Trimmed; required (min 1 char) when `category` is employer-facing (`job_application`, `employer_contact`, `interview_evaluation`); optional otherwise; max 150 chars; SIN check enforced |
| `position` | `string` | Conditional | Trimmed; required (min 1 char) when `category` is employer-facing; optional otherwise; max 150 chars; SIN check enforced |
| `contactMethod` | `ContactMethod` | Yes | Must be in `ContactMethod` allow-list |
| `contactMethodDetail` | `string` | Conditional | Trimmed; required (min 1 char) when `contactMethod === "other"`; empty/omitted otherwise; max 60 chars; SIN check enforced |
| `contactInfo` | `string` | No | Trimmed; contact name, email, phone, or location; max 200 chars; SIN check enforced |
| `jobUrl` | `string` | No | Trimmed; if non-empty, must parse as valid URL with protocol strictly `http:` or `https:`; max 500 chars; SIN check enforced |
| `outcome` | `ActivityOutcome` | Yes | Must be in `ActivityOutcome` allow-list |
| `notes` | `string` | No | Trimmed; max 1,000 chars; SIN check enforced |
| `createdAt` | `string` (ISO 8601 UTC) | Yes | Immutable creation timestamp |
| `updatedAt` | `string` (ISO 8601 UTC) | Yes | Updated on every edit (`>= createdAt`) |

### 2. `WorkspaceMeta`
Stored in IndexedDB object store `workspace_meta` under singleton key `"singleton"`. Contains **zero PII**.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `key` | `"singleton"` | Yes | Constant primary key |
| `lastBackupAt` | `string \| null` (ISO 8601 UTC) | Yes | Timestamp of most recent portable backup export, or `null` if never backed up |
| `changesSinceBackup` | `number` (integer `>= 0`) | Yes | Incremented on create/edit/delete/import; reset to `0` on backup export or clear-all |
| `schemaVersion` | `"1.0.0"` | Yes | Local store schema version |

### 3. `AuditExportRequest` (Transient — Never Persisted)
Form input for Audit Template PDF / CSV generation.

| Field | Type | Required | Validation Rules |
|-------|------|----------|------------------|
| `claimantName` | `string` | No | Trimmed; max 120 chars; SIN check enforced; used solely in PDF header, never saved to IndexedDB |
| `startDate` | `string \| null` (`YYYY-MM-DD`) | No | Valid calendar date if provided; must be `<= endDate` when both are provided |
| `endDate` | `string \| null` (`YYYY-MM-DD`) | No | Valid calendar date if provided; must be `>= startDate` when both are provided |

### 4. `PortableBackupEnvelope` (File Export / Import Contract)
Serialized as UTF-8 JSON (`loghunt-backup-YYYY-MM-DD.json`); formally specified in [contracts/portable-backup.schema.json](./contracts/portable-backup.schema.json).

| Field | Type | Required | Validation Rules |
|-------|------|----------|------------------|
| `app` | `"loghunt"` | Yes | Exact literal `"loghunt"` |
| `schemaVersion` | `"1.0.0"` | Yes | Semver string; v1 accepts `"1.0.0"` (major version `1`) |
| `exportedAt` | `string` (ISO 8601 UTC) | Yes | Valid ISO 8601 timestamp |
| `entries` | `JobSearchEntry[]` | Yes | Array of `0..10000` strictly validated `JobSearchEntry` objects; unique `id` values enforced |

### 5. `ActivitySummary` (Derived / Computed In-Memory)
Computed dynamically from stored `JobSearchEntry[]`:
- `totalCount`: total entries
- `last7DaysCount`: entries with `activityDate` within `[today - 6 days, today]`
- `last14DaysCount`: entries with `activityDate` within `[today - 13 days, today]`
- `daysSinceLastActivity`: integer days between `today` and max `activityDate`, or `null` if empty
- `countsByCategory`: record mapping each `ActivityCategory` to count

---

## Cross-Cutting Validation & Privacy Rules

1. **Permanent SIN Prohibition (FR-008, Constitution Principle II)**:
   - No SIN input field exists in any form or schema.
   - All free-text fields (`organization`, `position`, `contactMethodDetail`, `contactInfo`, `jobUrl`, `notes`, `claimantName`) are scanned against the 9-digit SIN pattern `(?<!\d)\d{3}(?:[\s-]\d{3}[\s-]\d{3}|\d{6})(?!\d)`.
   - On match, validation fails immediately with a prominent privacy warning ("Possible Social Insurance Number (SIN) detected. Never enter your SIN into LogHunt.") and blocks saving/exporting.
   - 10-digit phone numbers (e.g., `416-555-0199`, `4165550199`) do not match because of digit-boundary assertions.
2. **Safe URL Restriction (FR-009)**:
   - `jobUrl` only accepts `http:` and `https:` schemes; `javascript:`, `data:`, `file:`, etc. are rejected by validation and never rendered as clickable anchors.
3. **Backup Import Size & Atomicity (FR-016)**:
   - Maximum backup upload file size: **5 MB (5,242,880 bytes)**.
   - Maximum entries per backup: **10,000**.
   - Full JSON parsing and Zod schema validation complete in memory before any IndexedDB write transaction starts; any error leaves existing data untouched.

---

## State Transitions

### Backup Reminder State
- **Clean (`changesSinceBackup === 0` and `entries.length === 0`)**: No backup reminder shown.
- **Unbacked-up (`entries.length > 0` and `lastBackupAt === null`)**: Subtle banner noting records have not been backed up yet with one-click Download Backup.
- **Stale Backup (`entries.length > 0` and `changesSinceBackup > 0`)**: Subtle banner showing `lastBackupAt` and number of unsaved changes since last backup.
- **Up-to-date (`entries.length > 0` and `changesSinceBackup === 0` and `lastBackupAt !== null`)**: Quiet confirmation showing last backup date/time.

### Backup Import Lifecycle
`Idle` → `File Selected` → `Validating (size + JSON + schema + SIN scan)` →
  - on failure → `Rejected (clear error shown; store unchanged)`
  - on success → `Preview Ready (count, new vs. duplicate counts)` → user selects `Merge` or `Replace (explicit confirm)` → `Atomic Write` → `Completed (summary toast + refreshed list)`
