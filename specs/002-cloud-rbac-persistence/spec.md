# Feature Specification: Secure Cloud-Persisted EI Records with RBAC

**Feature Branch**: `002-cloud-rbac-persistence`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "now lets add more features to make this a persisted record that i plan to host on gcp. i want to add rbac, it should be secure and private"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Authenticated Cloud-Persisted EI Job Search Log (Priority: P1)

A Service Canada Employment Insurance (EI) claimant creates or signs in to a personal cloud account on LogHunt's hosted deployment, records and manages their daily EI job search activities across desktop and mobile devices, and accesses their persisted history reliably across sessions—with encryption in transit and at rest, strict server-side validation, permanent SIN prohibition, and complete isolation from other users' records.

**Why this priority**: Persisting records securely in the cloud across devices under verified user identity is the core capability requested for the hosted deployment, turning the v1 local-only tool into a durable multi-device record while preserving privacy.

**Independent Test**: Can be fully tested by registering a new user account, granting explicit privacy consent, logging and editing EI job search entries on one browser/device, signing in on a second browser/device to verify synchronized persistence, and confirming unauthenticated requests are rejected closed.

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor opens the hosted application, **When** they attempt to access any protected cloud record or cloud export action, **Then** access is denied closed and they are prompted to sign in (or continue in local-only mode without server storage).
2. **Given** a new user registers and explicitly accepts the cloud storage privacy notice, **When** they sign in and save a valid EI job search entry, **Then** the entry is validated server-side against Service Canada's allow-listed fields, persisted encrypted under their account, and immediately visible in their log.
3. **Given** an authenticated claimant has saved entries on Device A, **When** they sign in with the same account on Device B, **Then** all of their persisted entries are retrieved accurately with full field fidelity and remain strictly isolated from all other users.
4. **Given** an authenticated claimant attempts to submit an entry containing malformed data, an unsafe URL, a future activity date, or a 9-digit Social Insurance Number (SIN) pattern, **When** the request reaches the server, **Then** the server rejects the payload closed with clear, non-leaking validation errors and persists nothing.

---

### User Story 2 - Role-Based Access Control (RBAC), Ownership Isolation & Security Audit Trail (Priority: P1)

Every protected resource and action enforces both explicit role-based authorization (least-privilege defaults) and object-level ownership checks so claimants can manage only their own EI records, platform administrators can oversee system health, role administration, and security audit events without viewing private claimant job-search content, and every authentication failure, authorization denial, or role change emits a tamper-evident, PII-free security audit event.

**Why this priority**: RBAC, defense-in-depth ownership verification, and tamper-evident security auditing are non-negotiable security requirements for storing sensitive personal employment records in a hosted multi-user environment.

**Independent Test**: Can be fully tested by creating multiple claimant accounts and an administrator account, verifying cross-user read/update/delete attempts are denied closed, verifying privilege-escalation attempts are blocked, verifying administrators cannot inspect claimant job-search entry payloads, and confirming all security events appear in the audit log without leaking PII or credentials.

**Acceptance Scenarios**:

1. **Given** Claimant A and Claimant B both have persisted EI job search entries, **When** Claimant A attempts to view, edit, export, or delete any entry owned by Claimant B by guessing or replaying its identifier, **Then** the system denies the request closed with a consistent non-leaking error and emits a security audit event.
2. **Given** a standard Claimant account, **When** they attempt to access administrative endpoints (such as viewing global security audit logs or changing user roles), **Then** the system denies access closed based on RBAC permissions and logs the unauthorized attempt.
3. **Given** an authenticated Administrator account, **When** they inspect operational health, manage role assignments, or review security audit events, **Then** they can perform authorized administrative actions while remaining strictly prevented from reading private claimant job-search entries or exported audit documents.
4. **Given** an authentication failure, role assignment change, or authorization denial occurs, **When** the event is recorded, **Then** a tamper-evident security audit record captures event type, actor ID, target resource ID, outcome, timestamp, and correlation ID while containing zero PII, tokens, or job-search text.

---

### User Story 3 - Seamless Local-to-Cloud Migration & 6-Year Portable Ownership (Priority: P2)

A claimant who started using LogHunt's v1 local-first mode—or who holds a versioned `1.0.0` portable backup file—can sign in and migrate their local entries into their cloud account without creating duplicates, generate MSCA-ready Service Canada Audit Template PDFs and formula-safe CSVs from their cloud record, and export a `1.0.0` portable backup at any time so 6-year audit retention never depends solely on hosted service availability.

**Why this priority**: Preserves continuity with v1 local-first users and guarantees 6-year offline ownership even in the cloud-hosted model.

**Independent Test**: Can be fully tested by creating entries in local-first mode (or preparing a `1.0.0` portable backup file), signing in to a cloud account, importing/migrating the backup twice to confirm idempotent deduplication, exporting an MSCA-ready Audit PDF (<5 MB, unencrypted, blank SIN box) and CSV from cloud data, and re-exporting an identical `1.0.0` portable backup.

**Acceptance Scenarios**:

1. **Given** a claimant has existing entries stored locally on their device or in a valid `1.0.0` portable backup file, **When** they sign in and trigger migration/import into their cloud account, **Then** the server validates every entry strictly (including SIN checks and size bounds) and imports new entries idempotently without duplicating entries already present.
2. **Given** an authenticated claimant has cloud-persisted entries, **When** they trigger Audit Export (PDF or CSV) for all entries or a specific date range, **Then** they receive an unencrypted, MSCA-compatible (<5 MB) Service Canada Job Search Record PDF (with blank handwritten SIN box, never storing a SIN) or formula-safe CSV matching their filtered cloud entries.
3. **Given** an authenticated claimant wants an independent 6-year offline copy, **When** they download a portable backup from their cloud account, **Then** the downloaded file conforms to the versioned `1.0.0` portable backup format and can be restored in local-first mode or another account without data loss.

---

### User Story 4 - Privacy Controls, Explicit Consent & Full Account Deletion (Priority: P2)

Because cloud persistence stores personal employment records for Canadian residents, users review and explicitly opt in to clear, non-bundled privacy consent before any data is stored remotely, can view active sessions and sign out everywhere, and can permanently delete their entire cloud account and all persisted EI records on demand with explicit confirmation.

**Why this priority**: Explicit user consent, data minimization, and verified deletion rights are essential for user trust and Canadian privacy compliance (PIPEDA and Quebec Law 25) once records are persisted in the cloud.

**Independent Test**: Can be fully tested by verifying registration cannot complete without explicit non-prechecked consent, confirming users can revoke sessions across devices, and executing permanent account deletion followed by verification that zero entries or personal profile fields remain retrievable.

**Acceptance Scenarios**:

1. **Given** a new user is creating a cloud account, **When** they reach the consent step, **Then** consent to store EI job search records in the cloud is unbundled, never pre-checked, clearly states Canadian data storage and zero third-party sharing, and blocks cloud storage until explicitly accepted.
2. **Given** an authenticated user suspects unauthorized access or used a shared computer, **When** they revoke active sessions, **Then** all existing sessions across devices are invalidated immediately and require fresh authentication.
3. **Given** an authenticated user selects "Delete My Cloud Account & Data" and completes explicit confirmation (with a prompt to download a 6-year backup first), **When** deletion completes, **Then** their account profile and all cloud-persisted job search entries are permanently purged and cannot be recovered by any user or administrator.

---

### Edge Cases

- **Cross-user access / IDOR probing**: Requesting another user's entry ID returns a uniform authorization/not-found denial without confirming whether that ID exists for another user.
- **Role downgrade or account suspension mid-session**: Revoking a role or disabling an account takes effect promptly on protected requests without waiting indefinitely for long-lived credentials to expire.
- **Duplicate migration / double submission**: Re-running local-to-cloud migration or retrying a network request does not duplicate job search entries.
- **Accidental SIN submission**: Any 9-digit Canadian SIN pattern sent in entry fields, profile fields, or backup imports is rejected both client-side and server-side before storage or logging.
- **Malformed, oversized, or abusive requests**: Requests exceeding field lengths, pagination bounds, payload size limits (e.g., >5 MB backup import), or rate limits fail closed with consistent, non-leaking errors (no stack traces, internal topology, or query details).
- **Network loss during cloud session**: If connectivity drops while editing, the user receives clear feedback and retains unsaved form text so work is not lost; local-first mode remains available for offline use.
- **Last-admin lockout prevention**: Role administration MUST prevent removing or downgrading the final active administrator account so the system cannot enter an unmanageable state.
- **PII leakage prevention in observability**: Application errors, validation failures, and security audit logs MUST never record user email addresses (outside controlled identity records), job search notes, employer names, tokens, or session identifiers.

## Requirements *(mandatory)*

### Functional Requirements

#### Authentication & Identity

- **FR-001**: System MUST authenticate users before granting access to any cloud-persisted EI job search record or protected action, supporting three user-selectable sign-in methods bound to a unified verified user identity: (a) email and password (with required email verification and secure password reset), (b) passwordless single-use email magic link, and (c) optional federated Google sign-in.
- **FR-002**: System MUST issue short-lived, revocable authenticated sessions and provide explicit sign-out (current device) as well as "Sign out all devices" session revocation.
- **FR-003**: System MUST apply rate limiting and abuse protections to authentication, account creation, and sensitive account-management endpoints, failing closed with non-leaking error messages that do not enumerate whether an email address is registered.
- **FR-004**: System MUST continue to allow zero-account local-first usage on the client for users who choose not to create a cloud account, with opt-in sign-in for cloud persistence.

#### Role-Based Access Control (RBAC) & Security Auditing

- **FR-005**: System MUST enforce explicit Role-Based Access Control (RBAC) with deny-by-default least-privilege permissions across all protected endpoints and domain actions using two allow-listed roles: `claimant` (default role for registered users; create, read, update, delete, migrate, and export only their own EI job search records) and `admin` (privacy-restricted administrator; manage role assignments, view non-PII system health, and inspect redacted security audit events, with zero access to claimant job-search entries). Audit sharing remains strictly via claimant-generated static PDF/CSV exports.
- **FR-006**: System MUST enforce object-level ownership verification alongside role checks at every boundary so claimants can view, create, update, export, or delete only job search records they own.
- **FR-007**: System MUST strictly prohibit administrative roles from viewing, exporting, or modifying private claimant job-search entry payloads; administrative visibility is limited to non-PII system health, role assignments, and redacted security audit events.
- **FR-008**: System MUST prevent removing or demoting the last active administrator account.
- **FR-009**: System MUST emit tamper-evident, append-only security audit events for authentication failures, session revocations, role assignments/changes, authorization denials, account deletions, and administrative actions—recording event type, actor ID, target resource ID, decision/outcome, timestamp, and correlation ID with zero PII, credentials, or entry payloads.

#### Cloud-Persisted EI Records & Strict Input Validation

- **FR-010**: System MUST persist authenticated claimants' EI job search entries in durable cloud storage (targeted for GCP in a Canadian region) supporting all eight Service Canada qualifying activity categories and fields defined in `001-ei-job-search-log`.
- **FR-011**: System MUST validate all incoming requests server-side against explicit, versioned allow-list schemas (data types, calendar date validity, non-future dates, enumerated categories/methods/outcomes, `http`/`https`-only URLs, character length limits, pagination bounds, and 5 MB payload limits), failing closed with consistent, non-leaking validation errors.
- **FR-012**: System MUST permanently prohibit collecting or storing Social Insurance Numbers (SIN) in any cloud data store or log, and MUST detect and reject 9-digit Canadian SIN patterns on all server-side text inputs and backup imports.
- **FR-013**: System MUST support generating the Service Canada Audit Template PDF (unencrypted, <5 MB, blank handwritten SIN box, chronological ordering) and OWASP formula-neutralized CSV export from a claimant's cloud-persisted entries (optionally filtered by inclusive date range).

#### Dual-Mode Portability & Migration

- **FR-014**: System MUST allow authenticated claimants to import/migrate entries from local device storage or a versioned `1.0.0` portable backup file into their cloud account with strict server-side validation, idempotent merge deduplication by entry identifier, and explicit confirmation before any replace action.
- **FR-015**: System MUST allow authenticated claimants to export their complete cloud-persisted log at any time as a versioned `1.0.0` portable backup file compatible with v1 local-first mode for independent 6-year archiving.

#### Privacy, Consent, Encryption & Data Protection

- **FR-016**: System MUST encrypt all personal data and job search records in transit and at rest, and strictly partition stored records by authenticated user identity.
- **FR-017**: System MUST require explicit, granular, non-prechecked user consent before persisting any personal data in the cloud, clearly stating data purpose, Canadian storage location, retention expectations, and zero third-party data sharing or telemetry.
- **FR-018**: System MUST NEVER write PII, authentication tokens, session identifiers, or job-search entry payloads to application logs, metrics, error reports, or traces.
- **FR-019**: System MUST allow authenticated users to permanently delete individual entries or their entire cloud account and all associated job-search records on demand (with explicit confirmation and a reminder to download a 6-year backup first).
- **FR-020**: System MUST enforce secure-by-default configurations across all hosted services (strict transport security, strict security headers, no hardcoded secrets, fail-closed error handling without stack traces or internal details).

### Key Entities *(include if feature involves data)*

- **User Account**: Represents a registered user identity with immutable subject identifier, assigned RBAC role(s), account status (active/disabled), privacy consent record reference, created timestamp, and last updated timestamp.
- **Role & Permission Policy**: Defines allow-listed roles and their explicit least-privilege action permissions and resource-ownership rules.
- **Cloud Job Search Entry**: A cloud-persisted EI job search activity entry strictly owned by a single User Account (`ownerId`), preserving all Service Canada fields, stable entry UUID (`id`), and timestamps for 1:1 compatibility with the `1.0.0` portable backup schema.
- **Security Audit Event**: An immutable, redacted record of a security-sensitive action (event identifier, event type, actor subject ID, target resource ID, allow/deny outcome, UTC timestamp, correlation ID) containing zero PII or entry payloads.
- **Consent Record**: Captures explicit user opt-in to cloud data storage (consent policy version, granted timestamp, scope).
- **Authenticated Session**: Short-lived, revocable session state tying a verified user identity and role set to active client access.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: New users can complete account sign-up, explicit privacy consent, and save their first cloud-persisted EI job search entry in under 2 minutes.
- **SC-002**: Entries created, edited, or deleted on one authenticated device are accurately reflected on a second authenticated device within 5 seconds of loading/refreshing, with 100% field fidelity.
- **SC-003**: 100% of unauthorized access test cases—including unauthenticated calls, cross-user IDOR/BOLA attempts, role-escalation attempts, and admin attempts to read claimant job logs—are denied closed with zero data leakage and emit a corresponding redacted security audit event.
- **SC-004**: 100% of server-side security validation tests reject malformed schemas, unsafe URLs, oversized payloads (>5 MB), and 9-digit SIN patterns before persistence, and 0% of operational logs or security audit events contain PII, credentials, or job-search entry text.
- **SC-005**: 100% of valid v1 portable backups (`1.0.0`) migrate into a cloud account with zero data loss and zero duplicate entries on repeated merge imports, and exported cloud backups restore cleanly into v1 local-first mode.
- **SC-006**: Authenticated users can permanently delete their cloud account and all persisted EI entries in under 60 seconds, after which 0% of their job-search entries remain retrievable by any user or administrative role.
- **SC-007**: 100% of cloud-persisted user data resides in Canadian hosting infrastructure with encryption in transit and at rest verified active before production release.

## Assumptions

- **GCP Canadian Data Residency**: Hosting on Google Cloud Platform (GCP) will target a Canadian region (specifically Montreal, Quebec — `northamerica-northeast1`) so all cloud-stored data remains in Canada and simplifies both federal PIPEDA and Quebec Law 25 cross-border Privacy Impact Assessment obligations.
- **Dual-Mode Architecture Alignment**: Per LogHunt Constitution v1.1.0, v1 local-first mode remains available without an account, while all new cloud/backend capabilities introduced by this feature will adhere strictly to Constitution Principles I–VI (including Microservice Architecture, Authentication & RBAC, zero-trust internal networking, and Comprehensive Documentation).
- **Free Open-Source Public Utility Cost Posture**: Cloud persistence is designed for lean, low-idle-cost hosting on GCP appropriate for a free/open-source public utility; claimants remain encouraged to export `1.0.0` portable backups for independent 6-year retention.
- **English-Only Scope Retained for Initial Cloud Release**: Unless requested otherwise, the initial cloud-persisted RBAC release remains English-only (French localization can be layered in a subsequent increment).
- **No Direct Service Canada Integration**: LogHunt remains independent of Service Canada and My Service Canada Account (MSCA); no SINs are ever collected or stored.
- **Verified Email Account Linking**: Binding email+password, passwordless magic link, and optional Google sign-in to a single User Account requires verified email ownership so unverified providers cannot hijack existing accounts.
