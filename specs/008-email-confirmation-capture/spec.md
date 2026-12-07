# Feature Specification: Email Confirmation Forwarding for Job Application Logging

**Feature Branch**: `008-email-confirmation-capture`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Handoff from `.specify/assessments/email/decision.md` and user direction in clarification: use the Managed Inbound Email Forwarding option (Option B from `.specify/assessments/email/concept.md`) where claimants forward job application confirmation emails to a LogHunt-managed email address to populate their job search log."

## Clarifications

### Session 2026-12-06

- Q: Should the email capture flow handle one confirmation email at a time, or allow dropping multiple `.eml` files in a single batch? → A: User directed pivoting to the managed inbound email forwarding option (Option B from `concept.md`).
- Q: Which sender verification rule should apply to emails sent to a user's managed forwarding address? → A: Option A — Secret per-user address AND sender must match the user's verified account email (with SPF/DKIM pass).
- Q: Should forwarded confirmation emails always wait in a review queue before saving, or auto-log immediately when all required fields are extracted? → A: Option B — Auto-log immediately as a `JobSearchEntry` when all required fields are extracted cleanly and no duplicate or SIN warning is triggered; otherwise stage as a pending draft for review.
- Q: What should happen if a forwarded email contains a 9-digit Social Insurance Number (SIN) pattern? → A: Option B — Strip/redact the SIN-containing field and stage the remaining non-SIN fields as a draft with a privacy warning (never auto-log).
- Q: What payload size limit and staged draft queue bounds should apply to forwarded emails? → A: Option A — Max 1 MB inbound email payload (attachments stripped), max 50 pending staged drafts per user, and 30-day automatic expiration for unreviewed drafts.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Forward a Confirmation Email to Auto-Log or Stage an Application (Priority: P1)

An Employment Insurance (EI) claimant with a cloud-synced LogHunt account receives a job application confirmation email in their personal inbox. Instead of manually transcribing the details into LogHunt, the claimant forwards the confirmation email to their dedicated LogHunt forwarding address. LogHunt verifies the inbound email, extracts the job application details (organization, position, application date, contact method, outcome, and job link when present), and discards the raw email immediately. When all required fields pass validation and no duplicate or SIN warning is triggered, LogHunt auto-logs the `JobSearchEntry` immediately; if required fields are missing or a potential duplicate is detected, LogHunt stages a draft in the claimant's workspace for review and confirmation.

**Why this priority**: Selective forwarding delivers hands-off auto-logging from any email client or mobile device without requiring inbox OAuth permissions or exposing unrelated personal emails.

**Independent Test**: Can be fully tested by sending a valid confirmation email to a user's forwarding address from their verified account email, verifying the raw email is not persisted, and confirming either an immediate `JobSearchEntry` (when complete and unique) or a staged draft (when fields are missing or a duplicate is detected) appears in the workspace.

**Acceptance Scenarios**:

1. **Given** an authenticated cloud-synced claimant has a dedicated LogHunt forwarding address, **When** they forward a complete job application confirmation email that passes all validation rules and has no duplicate match, **Then** the system extracts the details, discards the raw email content, and auto-logs a `JobSearchEntry` with category "Job Application".
2. **Given** a forwarded confirmation email is missing required fields (such as position or organization) or matches a potential duplicate, **When** the system processes it, **Then** it stages a pending draft entry in the claimant's workspace so they can complete/review and confirm saving.
3. **Given** a claimant reviews a staged draft entry, **When** they edit any missing fields and confirm saving, **Then** the entry is saved as a standard `JobSearchEntry` and becomes exportable.

---

### User Story 2 - Reject Unauthorized, Oversized, or Malformed Inbound Emails (Priority: P2)

Because an inbound email address is reachable from the public internet, LogHunt must ensure only authorized, properly verified emails within size and rate limits are processed, preventing forged entries, spam, or resource exhaustion.

**Why this priority**: Security-first input validation and sender/alias verification are non-negotiable under LogHunt's constitution for any public-facing inbound boundary.

**Independent Test**: Can be tested by sending an inbound email with an unknown alias, failed sender verification, oversized payload/attachments, or excessive rate, and verifying the system rejects it without creating any draft or leaking user existence.

**Acceptance Scenarios**:

1. **Given** an inbound email arrives for an unknown or revoked forwarding alias, or fails sender authentication, **When** the inbound handler processes it, **Then** the email is rejected and discarded without creating a draft or disclosing whether an account exists.
2. **Given** an inbound email exceeds the maximum allowed payload size or rate limit, **When** the inbound handler receives it, **Then** it rejects the message cleanly without impacting other users.

---

### User Story 3 - Privacy Safeguards & Duplicate Awareness (Priority: P3)

Because forwarded confirmation emails and email signatures may accidentally contain a 9-digit Social Insurance Number (SIN) or duplicate an application the claimant already logged manually, LogHunt enforces SIN detection and duplicate warnings before any entry is finalized.

**Why this priority**: Upholds LogHunt's permanent SIN prohibition, PII-free observability rules, and audit-export accuracy.

**Independent Test**: Can be tested by forwarding an email containing a 9-digit SIN pattern (verifying the SIN content is blocked/redacted before persistence) and forwarding a confirmation matching an existing entry's organization, position, and date (verifying a duplicate notice appears).

**Acceptance Scenarios**:

1. **Given** a forwarded email contains a 9-digit SIN pattern in any extracted field, **When** the system processes it, **Then** the system strips/redacts the SIN-containing field, prevents auto-logging, and stages the remaining non-SIN fields as a draft with a prominent privacy warning (and blocks saving if the user re-enters a SIN).
2. **Given** the extracted organization, position, and date match an existing entry in the claimant's log, **When** the claimant reviews the staged draft, **Then** the system displays a clear potential-duplicate warning while allowing the claimant to edit, save anyway, or discard.

---

### Edge Cases

- What happens when a claimant rotates or disables their forwarding address? The previous alias is immediately invalidated and subsequent emails to it are rejected.
- What happens when an email contains HTML markup, attachments, or unsafe URLs (`javascript:`, `data:`, etc.)? Attachments and active HTML/scripts are stripped and discarded; any extracted `jobUrl` must pass strict `http:`/`https:` validation.
- What happens when a forwarded email is not a job application confirmation (e.g., spam or unrelated newsletter)? If no application details can be extracted or the user discards the staged draft, no `JobSearchEntry` is created and raw email content is never retained.
- What happens to local-first v1 users without a cloud account? Managed inbound email forwarding requires an opt-in cloud-synced account; local-first users continue using manual entry (and optional local backups).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide each opt-in cloud-synced claimant with a dedicated, rotatable inbound forwarding email address (alias) in their workspace settings.
- **FR-002**: System MUST authenticate and validate all inbound forwarded emails by requiring BOTH a valid active per-user forwarding alias AND a verified sender match against the claimant's verified account email (with passing SPF/DKIM authentication), rejecting unauthorized, malformed, or oversized messages without leaking account existence.
- **FR-003**: System MUST extract available job application details—organization name, position title, application date, contact method, outcome, and `http:`/`https:` job posting URL when present—from valid forwarded emails.
- **FR-004**: System MUST immediately discard raw email bodies, headers, and attachments after extraction and MUST NEVER persist raw email payloads or log email PII/bodies in observability streams.
- **FR-005**: System MUST automatically save the extracted record as a `JobSearchEntry` when all required fields are present, all validation/SIN checks pass, and no duplicate is detected; otherwise, the system MUST stage the extracted details as a pending draft requiring claimant review before creating a `JobSearchEntry`.
- **FR-006**: System MUST enforce all existing `JobSearchEntry` validation rules and the permanent 9-digit SIN prohibition on all extracted fields prior to persistence; if a 9-digit SIN pattern is detected in an extracted field during inbound processing, the system MUST strip/redact that field, skip auto-logging, and stage the remaining non-SIN fields as a draft with a privacy warning.
- **FR-007**: System MUST detect potential duplicate entries (matching existing entries by organization, position, and activity date) and route matching forwards to the staged draft queue with a duplicate warning instead of auto-logging.
- **FR-008**: System MUST enforce a maximum 1 MB inbound email payload size limit, strip all attachments, sanitize HTML content, enforce per-user/per-IP rate limits on the inbound forwarding boundary, and cap pending staged drafts at 50 per user with automatic expiration after 30 days.

### Key Entities *(include if feature involves data)*

- **ForwardingAlias**: Per-user, rotatable, cryptographically random inbound email identifier associated with a verified cloud-synced claimant account (can be enabled, rotated, or disabled).
- **StagedEmailDraft**: Pending extracted application record (`activityDate`, `organization`, `position`, `contactMethod`, `outcome`, `jobUrl`, `contactInfo`, `notes`, `duplicateWarning`, `sinRedactedWarning`, `expiresAt`) awaiting claimant confirmation or dismissal (max 50 pending per user, 30-day expiration); contains zero raw email bodies or attachments.
- **JobSearchEntry**: Existing persistent job search log entity created when a claimant confirms a staged draft.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Complete, unique forwarded confirmation emails are auto-logged into the claimant's workspace without manual data entry; incomplete or duplicate-flagged forwards can be reviewed and confirmed by the claimant in under 30 seconds of active interaction.
- **SC-002**: 100% of raw forwarded email bodies, headers, and attachments are discarded immediately after extraction with zero raw email content persisted or written to logs.
- **SC-003**: 100% of unauthorized, spoofed, or oversized inbound messages are rejected without creating drafts or disclosing account existence.
- **SC-004**: 100% of extracted fields containing a 9-digit SIN pattern or unsafe URL scheme are blocked from persistence.

## Assumptions

- Managed inbound email forwarding is an opt-in capability for cloud-synced (v2) claimant accounts, since an unauthenticated local-first browser workspace has no backend identity or inbound mail receiver.
- Claimants can rotate or disable their forwarding address at any time if it receives spam or unwanted mail.
- Initial extraction heuristics prioritize common ATS and job-board confirmation formats (e.g., LinkedIn, Indeed, Greenhouse, Workday, Ashby, Lever, Government of Canada Job Bank) with manual editing available in the draft review step.
