# Feature Specification: Local-First Service Canada EI Job Search Log

**Feature Branch**: `001-ei-job-search-log`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "use the handoff summary in .specify/assessments/loghunt/decision.md to specify the approved loghunt concept"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Record and Manage Daily EI Job Search Activities (Priority: P1)

A Service Canada Employment Insurance (EI) regular benefits claimant opens LogHunt in a desktop or mobile web browser with no sign-up or account required, logs each job search activity—covering both direct applications and Service Canada's broader qualifying "reasonable and customary efforts"—and reviews, searches, filters, edits, or deletes entries chronologically, with all records saved privately on their own device.

**Why this priority**: Daily capture of qualifying EI job search efforts across fragmented job boards and offline channels is the core value proposition. Without fast, reliable, privacy-safe daily logging, claimants have no structured record to export during an audit.

**Independent Test**: Can be fully tested by opening the app in a fresh browser session on desktop and mobile, logging both a direct job application and a non-application qualifying activity (such as resume preparation or networking), editing and deleting entries, reloading the browser to confirm local persistence, and verifying zero personal data leaves the device.

**Acceptance Scenarios**:

1. **Given** a first-time user opens LogHunt in a web browser, **When** they arrive at the main view, **Then** they can immediately create a job search entry with no login wall, registration prompt, or server account creation, and see clear guidance on what activities qualify for Service Canada EI.
2. **Given** a claimant is recording a job application, **When** they select the "Job Application" category and enter a valid date, employer/organization name, position sought, application method, optional contact info or job posting link, outcome, and optional notes and save, **Then** the entry is validated, stored locally on their device, and immediately appears in their chronological log.
3. **Given** a claimant is recording a non-application qualifying effort (such as preparing a resume/cover letter, registering with a job bank/agency, attending a workshop/job fair, networking, or assessing employment opportunities), **When** they select that category and submit with the relevant fields (without being forced to enter a fake employer name when none applies), **Then** the entry is accepted and clearly labeled by its Service Canada qualifying category.
4. **Given** a claimant has saved entries in their log, **When** they reload or reopen the browser on the same device, **Then** all previously saved entries remain intact and searchable/filterable by date range, activity category, outcome, or keyword.
5. **Given** a claimant edits or deletes an existing entry, **When** they confirm the change, **Then** the updated state is immediately persisted locally (with explicit confirmation required before permanent deletion).
6. **Given** a claimant attempts to submit an entry with missing required fields, an invalid date, an invalid URL format, or text exceeding allowed length limits, **When** they attempt to save, **Then** the system rejects the submission with clear, field-specific validation messages and preserves their entered form input so nothing is lost.
7. **Given** a claimant types a 9-digit sequence resembling a Canadian Social Insurance Number (SIN) into any input field, **When** the pattern is detected, **Then** the system displays a prominent privacy warning instructing the user not to enter their SIN into LogHunt and requires explicit correction before saving.

---

### User Story 2 - Generate an Audit-Ready Service Canada Template Export (Priority: P1)

When responding to a Service Canada EI periodic review or audit—or archiving records at the end of a bi-weekly reporting period—a claimant selects either their entire log or a specific claim date range, optionally provides document-header details (such as their name and claim period dates, never a SIN), and generates a cleanly populated, Service Canada-oriented Job Search Record PDF (unencrypted and under 5 MB for My Service Canada Account upload or printing/mailing) as well as a CSV spreadsheet export.

**Why this priority**: Turning daily logged data into a clean, submission-ready audit template is the primary outcome that differentiates LogHunt from ad-hoc notes and directly addresses audit stress and MSCA upload requirements.

**Independent Test**: Can be fully tested by populating a log with diverse entries across multiple dates, selecting a date range, generating both the filled audit-template PDF and CSV export, and verifying the outputs contain all expected Service Canada fields in chronological order, include a blank handwritten SIN line on the PDF without storing any SIN, remain unencrypted and under 5 MB, and neutralize special characters safely.

**Acceptance Scenarios**:

1. **Given** a claimant has one or more logged activities, **When** they open the Audit Export workflow and generate the audit-template PDF, **Then** the system populates a structured, chronological Service Canada Job Search Record template containing a summary header (claimant name if provided for export, covered date range, total activities, category breakdown, generation date, and a blank handwritten SIN box for mailed submissions) followed by a legible table of all matching entries with date, activity category, employer/organization, position/work sought, method & contact/link, outcome, and notes.
2. **Given** a claimant wants to export records for a specific EI audit window, **When** they specify a start date and end date, **Then** only entries within that inclusive date range are included in both the summary counts and the exported PDF/CSV document, and the header accurately reflects the selected range.
3. **Given** a claimant exports an audit-template PDF for My Service Canada Account (MSCA) submission, **When** the PDF is created, **Then** it is unencrypted (not password-protected), formatted for standard letter printing with clean page breaks and repeated column headers across pages, and stays under 5 MB for standard multi-month logs (up to at least 500 entries).
4. **Given** a claimant wants a spreadsheet copy of their log, **When** they export to CSV, **Then** all matching entries are downloaded in a properly escaped CSV file with clear column headers matching Service Canada's expected fields, with values safely neutralized against spreadsheet formula injection.
5. **Given** a claimant has no entries matching the chosen date range (or an empty log), **When** they attempt to export, **Then** the system prevents generating an empty audit document and clearly explains that no matching activities exist for the selected range.

---

### User Story 3 - Back Up, Restore, and Manage Records Across the 6-Year Retention Window (Priority: P2)

Because Service Canada requires claimants to keep EI job search records for 6 years and v1 stores records locally on the user's device, a claimant can export a versioned portable backup file at any time, see non-intrusive reminders when unbacked-up changes accumulate, restore or transfer records onto another browser or device (choosing to merge without duplicates or replace), and permanently clear local device data when finished.

**Why this priority**: Local-first storage removes server-side privacy risks and hosting costs, but creates a real risk of losing history if browser data is cleared or a device is replaced during the 6-year retention window. Portable versioned backups protect users immediately and establish the exact migration contract needed for the optional v2 backend.

**Independent Test**: Can be fully tested by exporting a portable backup file, clearing local device data (or opening a second clean browser session), importing the backup in both replace and merge modes, verifying zero data loss and zero duplicate records on repeated imports, and verifying malformed or unsupported backup files are rejected safely without altering existing data.

**Acceptance Scenarios**:

1. **Given** a claimant has logged job search activities, **When** they select "Download Backup", **Then** the system exports a single self-contained, schema-versioned portable backup file containing all entries, schema version metadata, and export timestamp, and updates the "last backed up" indicator.
2. **Given** a claimant has added or modified entries since their last backup (or has never backed up), **When** they view the main log, **Then** a subtle, non-blocking reminder displays their backup status and offers one-click backup download.
3. **Given** a claimant imports a valid portable backup file into a browser that already contains entries, **When** they upload the file, **Then** the system validates the file structure and schema version, previews the number of entries found, and lets the user choose between merging (skipping entries already present by unique entry identifier) or replacing existing entries with explicit confirmation.
4. **Given** a user attempts to import a corrupted, malformed, oversized, or incompatible-version backup file, **When** the file is submitted, **Then** the system fails closed with a clear, non-technical error message and leaves all existing local records completely unchanged.
5. **Given** a claimant is using a shared device or wants to remove their local records after exporting, **When** they trigger "Clear All Local Data" and complete explicit confirmation, **Then** all stored job search entries and optional local settings are permanently deleted from the device.

---

### User Story 4 - Review Activity Summary and Service Canada Compliance Guidance (Priority: P3)

A claimant views an at-a-glance summary of their recent job search consistency (such as entries logged in the current week, current 14-day window, total activities, and distribution across qualifying categories) alongside concise Service Canada record-keeping guidance and clear non-affiliation/non-legal-advice notices, comfortably on both desktop and smartphone screens.

**Why this priority**: Claimants experience recurring uncertainty over what counts as "reasonable and customary efforts" and whether they are logging consistently enough for bi-weekly EI reports. Lightweight guidance and progress summaries reduce anxiety without adding feature bloat.

**Independent Test**: Can be fully tested by logging entries across multiple dates and categories, verifying summary metrics update accurately in real time, inspecting the Service Canada qualifying-activities guide and disclaimer, and exercising all workflows at mobile (360px) and desktop viewport sizes.

**Acceptance Scenarios**:

1. **Given** a claimant has logged entries across different dates and categories, **When** they view the dashboard summary, **Then** they see accurate counts for the past 7 days, past 14 days, overall total, days since last logged activity, and a breakdown by qualifying category.
2. **Given** a claimant is unsure whether an effort (such as tailoring a resume or attending a job fair) counts for EI, **When** they open the built-in EI Record-Keeping Guide, **Then** they see Service Canada's recognized activity categories, expected log details, the 6-year retention reminder, MSCA upload constraints (<5 MB, unencrypted), and a clear notice that LogHunt is an independent open-source utility not affiliated with Service Canada and does not constitute legal advice.
3. **Given** a claimant opens LogHunt on a mobile phone (360px viewport width or wider), **When** they log an activity, filter their list, or generate an export, **Then** all forms, controls, and summaries remain legible and operable without horizontal page overflow.

---

### Edge Cases

- **Storage unavailable or quota exceeded**: If the browser blocks or restricts local persistence (for example, strict private-browsing settings or storage exhaustion), the system MUST display a prominent warning explaining that records may not persist after closing the tab and encourage immediate backup download.
- **Large multi-month or multi-claim logs (500+ entries)**: The log list MUST remain responsive to search/filter, and the PDF audit-template export MUST paginate cleanly across multiple pages while remaining under 5 MB; if an unusually large export approaches or exceeds 5 MB, the system MUST warn the user and prompt them to export by smaller date ranges.
- **Inverted or future date ranges**: If a user enters an export start date later than the end date, validation MUST block export with a clear message. If a user enters an activity date in the future, the system MUST prevent saving (or clearly disallow future dates for completed efforts) to protect audit integrity.
- **Non-application activities without an employer**: For categories like "Resume / Cover Letter Preparation" or "Job Bank / Agency Registration", an employer name may not exist; the system MUST allow entering a platform, organization, or brief activity subject without forcing artificial employer data.
- **Untrusted text & injection characters**: User-entered text containing markup characters (`<script>`, HTML tags), quotes, line breaks, or spreadsheet formula prefixes (`=`, `+`, `-`, `@`) MUST be rendered safely as plain text in the UI and PDF and neutralized in CSV exports so exported spreadsheets cannot execute formulas.
- **Accidental SIN input**: If a claimant types a 9-digit Canadian SIN pattern (with spaces, hyphens, or plain digits) into notes, employer, or contact fields, the system MUST warn them immediately and block saving until removed so SINs are never stored.
- **Repeated backup imports**: Re-importing the same portable backup file in merge mode MUST be idempotent, producing zero duplicate entries.
- **Malformed or oversized backup import**: Uploading a non-backup file, truncated file, file with unexpected/invalid field types, or a file exceeding the maximum import size bound MUST fail cleanly without mutating any existing records.
- **Optional export-only personal details**: Claimant full name entered for an audit PDF header MUST be optional and explicitly distinguished from required log entries; users MUST be able to export without saving their name locally if they prefer.

## Requirements *(mandatory)*

### Functional Requirements

#### Core Logging & Management

- **FR-001**: System MUST allow users to create, view, edit, and delete EI job search activity entries immediately upon opening the application without creating an account, logging in, or connecting to a backend server.
- **FR-002**: System MUST support an explicit allow-listed taxonomy of Service Canada's recognized "reasonable and customary efforts" activity categories:
  1. Job Application
  2. Contacting a Prospective Employer
  3. Interview / Competency Evaluation
  4. Networking
  5. Job Fair / Workshop / Employment Event
  6. Registering with Job Bank / Job Board / Agency
  7. Preparing Resume / Cover Letter
  8. Assessing Employment Opportunities
- **FR-003**: Each job search activity entry MUST capture:
  - Activity date (required, valid calendar date, not in the future)
  - Activity category (required, from FR-002 allow-list)
  - Employer, organization, or platform name (required for employer-facing categories; optional/labeled as "Organization / Platform / Subject" for self-directed categories such as resume preparation)
  - Position or type of work sought (required for applications, employer contacts, and interviews; optional for general search activities)
  - Method of contact or channel (required, allow-listed common methods such as Online Portal, Email, Company Website, Job Bank, In-Person, Phone, Video Call, Self-Directed, or Other with short label)
  - Contact person, contact info, or job posting URL (optional)
  - Outcome / status (required, allow-listed values: Submitted / Applied, Waiting for Response, Follow-Up Needed, Interview Scheduled, Completed, Offer Received, Position Filled / Not Selected, No Response)
  - Notes / details (optional, bounded length)
- **FR-004**: System MUST persist all job search activity entries locally on the user's device so records remain available across browser sessions without transmitting any entry data to external servers.
- **FR-005**: Users MUST be able to view their entries sorted chronologically (default newest-first in the working view, with oldest-first chronological ordering available and used by default in audit exports) and filter/search by date range, activity category, outcome, and free-text keyword.
- **FR-006**: System MUST require explicit user confirmation before permanently deleting an individual entry or clearing all local records.

#### Privacy, Security & Input Validation

- **FR-007**: System MUST operate with zero server-side collection, transmission, or storage of user job-search data or PII in v1, and MUST NOT load third-party analytics, tracking pixels, or telemetry scripts without explicit user consent (default: zero telemetry).
- **FR-008**: System MUST NEVER provide a Social Insurance Number (SIN) input field or store SINs anywhere; furthermore, the system MUST detect 9-digit SIN-like patterns in text fields, warn the user not to enter their SIN, and prevent saving until the pattern is removed.
- **FR-009**: System MUST enforce strict allow-list validation on all user inputs and imported backup files—including data types, date validity, URL format (restricting clickable links to safe `http`/`https` schemes only), enumerated values, and explicit character-length and file-size bounds—failing closed with clear, non-leaking validation messages.
- **FR-010**: System MUST safely encode all user-supplied text when displaying entries in the UI, rendering audit-template PDFs, and exporting CSV files (including neutralizing leading formula characters `=`, `+`, `-`, `@` in CSV cells) to prevent script injection and spreadsheet formula injection.

#### Audit-Ready Template Export

- **FR-011**: System MUST provide an Audit Export workflow that takes all logged entries (or a user-selected inclusive claim date range) and automatically populates a clean, structured, Service Canada-oriented Job Search Record template as an unencrypted, non-password-protected PDF document.
- **FR-012**: The populated Audit Template PDF MUST include:
  - A document header displaying title ("Employment Insurance Job Search Record"), optional claimant name (entered at export time, not required to be stored), covered date range, export generation date, total activity count, and summary breakdown by activity category.
  - A blank, clearly labeled handwritten/fillable box on the document for "Social Insurance Number (SIN) — complete only if mailing to Service Canada" (never pre-filled or stored by the app).
  - A chronological (oldest-to-newest) table containing all matching entries with Date, Activity Category, Employer / Organization, Position / Work Sought, Method & Contact/Link, Outcome, and Notes.
  - Clean multi-page pagination with page numbers ("Page X of Y") and repeated table headers on each page, sized for standard US Letter (8.5" × 11") printing.
  - A footer disclaimer noting that the document is a self-maintained record generated by LogHunt (independent open-source utility, not an official Service Canada form).
- **FR-013**: System MUST check the generated PDF size against Service Canada's My Service Canada Account (MSCA) ~5 MB upload guideline and display the resulting file size alongside a clear warning and date-range splitting guidance if an export approaches or exceeds 5 MB.
- **FR-014**: System MUST also allow exporting the same selected entries as a standards-compliant CSV file with clear headers matching Service Canada's expected log fields.

#### Portable Backup, Restore & 6-Year Durability

- **FR-015**: System MUST allow users to download a self-contained, schema-versioned portable backup file containing all stored job search activity entries, stable unique entry identifiers, schema version metadata, and export timestamp—designed to support offline 6-year retention, device migration, and future compatibility with the optional v2 backend.
- **FR-016**: System MUST allow users to import a portable backup file, validating its schema version, structure, size bounds, and every entry before making any change; upon passing validation, the system MUST preview the entry count and let the user choose either **Merge** (preserving existing entries and skipping duplicates by unique identifier) or **Replace** (overwriting existing local entries after explicit confirmation).
- **FR-017**: System MUST track the timestamp of the user's most recent backup export and display a non-blocking backup status indicator/reminder whenever unbacked-up changes exist.
- **FR-018**: System MUST provide a "Clear All Local Data" action (with explicit confirmation and a reminder to download a backup first) that completely removes all locally stored entries and optional settings from the browser.

#### Summary, Guidance & Usability

- **FR-019**: System MUST display a real-time summary of the user's logged efforts—including activities logged in the last 7 days, last 14 days (aligning with bi-weekly EI reporting), total logged entries, days since last logged entry, and counts by activity category.
- **FR-020**: System MUST include an accessible, plain-language EI Record-Keeping Guide summarizing Service Canada's qualifying "reasonable and customary efforts," expected log fields, the 6-year retention period, MSCA upload rules (unencrypted PDF/image under 5 MB, no employer signatures required), and a prominent non-affiliation and non-legal-advice disclaimer.
- **FR-021**: System MUST be fully responsive and usable across desktop and mobile web browsers (English-only in v1), and once loaded, core logging and local export workflows MUST function even with intermittent or offline connectivity.

### Key Entities *(include if feature involves data)*

- **Job Search Activity Entry**: A single dated record of a qualifying EI job search effort. Key attributes: unique entry identifier, activity date, activity category (allow-listed), employer/organization/platform, position/work sought, contact method/channel (allow-listed), contact details or reference URL (optional), outcome/status (allow-listed), notes (optional), created timestamp, and last updated timestamp.
- **Audit Export Header (Transient / Export-Time)**: Optional claimant context used to populate the header of a generated Audit Template PDF—claimant display name, selected start date, selected end date—kept optional and explicitly excluding SIN.
- **Audit Template Export Document**: A generated compliance artifact (unencrypted PDF or CSV) produced from a chronological set of Job Search Activity Entries plus optional Audit Export Header metadata, formatted for Service Canada MSCA upload or physical printing/mailing.
- **Portable Log Backup**: A versioned, self-contained archive of a user's complete collection of Job Search Activity Entries plus schema version and export timestamp metadata, enabling independent 6-year storage, cross-device transfer, and future v2 backend import.
- **Local Workspace State**: Minimal non-sensitive client metadata stored alongside entries—specifically last backup timestamp and count of changes since last backup—to power backup reminders without tracking personal identity.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: First-time users can open LogHunt and record their first complete EI job search activity in under 60 seconds with zero account setup or registration steps.
- **SC-002**: Returning users can record a routine daily job search activity in under 30 seconds on both desktop and mobile web browsers.
- **SC-003**: 100% of generated Audit Template PDF exports containing up to 500 activity entries are unencrypted, stay under 5 MB (within MSCA upload limits), include all Service Canada-expected fields in chronological order, and require zero manual reformatting prior to submission.
- **SC-004**: Generating an Audit Template PDF or CSV export for up to 500 entries completes in under 3 seconds on standard consumer desktop and mobile devices.
- **SC-005**: 100% of valid portable backup exports restore into a clean browser session with zero data loss and zero duplicate entries on repeated merge imports, while 100% of malformed, oversized, or incompatible backup files are rejected without modifying existing records.
- **SC-006**: Zero user job-search data, personal identifiers, or analytics telemetry are transmitted over the network during v1 usage, and 100% of tested SIN-formatted inputs trigger the privacy warning and are prevented from being stored.
- **SC-007**: All primary workflows (create/edit/delete/filter entries, export Audit Template PDF/CSV, export/import backup, view guidance) are completable without horizontal form scrolling on mobile screens (360px width and above) as well as desktop viewports.
- **SC-008**: In post-launch validation with EI claimants, at least 80% of surveyed users report greater confidence in their Service Canada audit readiness compared to their prior tracking method (spreadsheets, notebooks, or email folders).

## Assumptions

- **Operating model**: LogHunt v1 is delivered as a free, open-source public utility with zero paid subscription tiers and minimal static hosting overhead.
- **Language & jurisdiction scope for v1**: v1 launches in English only and stores all user data locally on the user's device, deferring French localization and Quebec Law 25 cloud-hosting infrastructure (e.g., Privacy Impact Assessment, cloud data residency) until the optional v2 hosted backend phase.
- **Audit template acceptance**: Service Canada's published guidance specifies required information fields (date, employer/organization, contact info, method/activity type, position sought, outcome) rather than mandating a single proprietary third-party software format; a clean, chronological, US Letter PDF covering all published fields (unencrypted, under 5 MB, with a blank handwritten SIN box for mailed submissions) is assumed sufficient for audit submission unless official Service Canada feedback indicates a specific form layout is required.
- **Phased architecture alignment**: Per LogHunt Constitution v1.1.0, v1 operates in local-first client mode with zero server-side PII, while establishing a versioned portable backup schema that will enable seamless migration into an optional v2 microservice + Authentication/RBAC cloud-sync backend and companion mobile apps if v1 adoption validates demand.
- **Single-device primary workflow in v1**: Claimants using v1 are assumed to log primarily on one device (desktop or mobile browser) and use portable backup export/import if they switch devices prior to optional v2 cloud sync.
- **No attachments in v1**: Claimants retain secondary proof (such as email confirmations or job posting screenshots) in their own email or device folders rather than uploading heavy attachments into LogHunt, keeping local storage lightweight and ensuring PDF exports remain comfortably under MSCA's 5 MB upload ceiling.
- **Browser environment**: Target users access LogHunt via modern evergreen desktop or mobile browsers with standard client-side storage enabled; degraded environments (such as strict private browsing) are handled gracefully via storage-availability warnings and instant backup downloads.
