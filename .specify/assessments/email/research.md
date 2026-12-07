# Idea Research: Email Inbox Job Application Auto-Logging

- **Slug**: email
- **Created**: 2026-12-06T22:45:00-05:00
- **Evidence confidence (overall)**: medium

## Users & Demand

- **Zero internal usage telemetry**: LogHunt v1 intentionally collects zero analytics or telemetry (`README.md`), so there is no internal behavioral data on how often users miss logging applications or abandon manual entry — [source: `README.md`] (confidence: high).
- **Observed coping behavior relies on email**: Prior assessment research found that EI claimants commonly keep saved confirmation emails in email folders as informal proof and face hours of retroactive reconstruction from old emails if selected for a Service Canada audit — [source: `.specify/assessments/loghunt/research.md`, `.specify/assessments/loghunt/problem.md`] (confidence: medium).
- **Stated vs. observed demand**: Manual copy-pasting of company names, roles, and statuses into job trackers is widely cited as tedious in high-volume job searches, motivating automated email-parsing workflows and tools — [source: `search_web` summary citing Medium/GitHub/Simplify] (confidence: medium).
- **User willingness to grant inbox access to LogHunt**: Unknown whether EI claimants—who value LogHunt's local-first, zero-server-PII posture—would trust or grant OAuth inbox read access to an open-source EI tracker — ASSUMPTION (confidence: low).

## Prior Art

- **Internal prior assessment**: `.specify/assessments/loghunt/concept.md` explicitly flagged "email-parsing integrations" as a **rabbit hole** to avoid during initial product scoping — [source: `.specify/assessments/loghunt/concept.md#L28`] (confidence: high).
- **Existing LogHunt v1 & v2 architecture**:
  - v1 is a static, local-first PWA (GitHub Pages) storing `JobSearchEntry` records in browser IndexedDB with zero backend servers and zero server-side PII (`README.md`, `specs/001-ei-job-search-log/data-model.md`).
  - v2 adds optional opt-in cloud sync microservices (`api-gateway`, `identity-service`, `records-service`, `audit-service`) deployed to GCP Cloud Run, with Google OIDC (`email_verified: true`) for sign-in only—not Gmail API scopes (`README.md`, `specs/002-cloud-rbac-persistence/spec.md`) — [source: `README.md`, `specs/001-ei-job-search-log/data-model.md`, `specs/002-cloud-rbac-persistence/spec.md`] (confidence: high).
- **Competitor approaches**:
  - **Simplify**: Uses Gmail OAuth integration to read recruiting conversations and suggest status updates, plus a proxy email service (`letterfern`) for application verifications — [source: `search_web` summary citing `simplify.jobs`] (confidence: medium).
  - **Teal & Huntr**: Rely primarily on browser extensions (clicking to save jobs while browsing LinkedIn/Indeed/Greenhouse) rather than direct inbox OAuth parsing in their core free models — [source: `search_web` summary citing `offboard.co`, `loopcv.pro`, `simplify.jobs`] (confidence: medium).
  - **Open-source / DIY parsers**: Developers commonly combine Gmail API + regex/LLMs via scripts or GitHub Actions to extract company, role, and status from ATS confirmation emails (e.g., Greenhouse, Ashby, Workday) — [source: `search_web` summary citing `github.com`, `medium.com`, `substack.com`] (confidence: medium).

## Market & Context

- **Status quo alternatives**: Claimants currently rely on manual logging in LogHunt, spreadsheets, paper notebooks, email confirmation folders, or commercial trackers with browser extensions (Teal, Huntr) or Gmail OAuth (Simplify) — [source: `.specify/assessments/loghunt/research.md`, `search_web` summary] (confidence: high).
- **Scope mismatch with EI requirements**: Email confirmations only capture online/email job applications (`job_application`). Service Canada's EI taxonomy in LogHunt tracks 8 `ActivityCategory` types (including `employer_contact`, `interview_evaluation`, `networking`, `job_fair_workshop`, `job_bank_registration`, `resume_cover_letter`, `assessing_opportunities`), many of which do not generate confirmation emails — [source: `specs/001-ei-job-search-log/data-model.md#L7-L20`] (confidence: high).
- **Cost of doing nothing**: Without auto-logging, users continue manual entry (or import/export JSON backups) for applications while retaining confirmation emails in their own inbox as secondary proof (`specs/001-ei-job-search-log/spec.md#L186`) — [source: `specs/001-ei-job-search-log/spec.md`] (confidence: high).

## Data & Constraints

- **Google OAuth Restricted Scope & CASA Assessment**:
  - Requesting `gmail.readonly` (or `gmail.modify`) is a **restricted scope**. If email data passes through or is stored on a remote backend, Google requires an annual **Cloud Application Security Assessment (CASA)** by an App Defense Alliance–authorized lab — [source: `search_web` summary citing `google.dev`, `secusy.ai`, `aiemaily.com`] (confidence: high).
  - **CASA AL1 (Tier 2)** typically costs **$499–$999/year** (up to $3,000 managed), and **CASA AL2 (Tier 3)** costs **$2,999–$5,400+/year** plus certification fees, recurring annually — [source: `search_web` summary citing `secusy.ai`] (confidence: medium).
  - **On-device exemption**: Apps that process data strictly client-side (never transmitting or storing raw email data, headers, or tokens on a remote server) may qualify for exemption from server-side CASA, though OAuth verification still applies — [source: `search_web` summary citing `google.dev`] (confidence: medium).
- **LogHunt Constitution & Privacy Constraints**:
  - **Principle II (User Privacy & Data Protection)**: Requires data minimization, zero PII in logs/metrics/traces, zero server-side PII in local-first mode, and permanent SIN prohibition (all free-text fields must pass the 9-digit SIN regex check before saving) — [source: `.specify/memory/constitution.md#L30-L40`, `specs/001-ei-job-search-log/data-model.md#L108-L112`] (confidence: high).
  - **Principle I & III**: Requires strict input validation (allow-lists, size/rate bounds, XSS/injection resistance) on all untrusted external API data (raw email bodies/HTML are untrusted input) — [source: `.specify/memory/constitution.md#L18-L51`] (confidence: high).
- **Data Model Mapping**:
  - `JobSearchEntry` requires `activityDate`, `category`, `organization` (max 150 chars), `position` (max 150 chars), `contactMethod` (allow-listed enum), `outcome` (allow-listed enum), and optional `contactInfo` / `jobUrl` / `notes` — [source: `specs/001-ei-job-search-log/data-model.md#L48-L66`] (confidence: high).
  - Confirmation emails vary widely in format across ATS platforms and recruiters; extracting `position`, `organization`, `jobUrl`, and `contactMethod` reliably without false positives or missed confirmations is non-trivial — ASSUMPTION (confidence: medium).
- **Non-Gmail Providers**: Microsoft (Outlook/Hotmail via Microsoft Graph `Mail.Read`), Yahoo, Apple iCloud, and custom IMAP servers each require separate OAuth apps or credentials, and pure browser-based SPAs cannot open raw IMAP TCP sockets directly — ASSUMPTION (confidence: medium).

## Evidence Against the Idea

- **Previously rejected as a rabbit hole**: LogHunt's own product assessment explicitly categorized email-parsing integrations as a rabbit hole — [source: `.specify/assessments/loghunt/concept.md#L28`] (confidence: high).
- **Recurring CASA compliance cost vs. free open-source model**: LogHunt is a free, open-source utility (`README.md`). Server-side Gmail API integration triggers annual CASA audits ($500–$5,400+/year) plus ongoing OAuth verification maintenance — [source: `README.md`, `search_web` summary citing `secusy.ai`] (confidence: high).
- **Privacy & trust friction**: Granting `gmail.readonly` exposes a user's entire personal inbox (financial, medical, personal messages) to the app, creating a high trust barrier that conflicts with LogHunt's privacy-minimized positioning — [source: `.specify/memory/constitution.md`, `search_web` summary] (confidence: medium).
- **Partial coverage & parsing fragility**: Only covers emailed confirmations (a subset of `job_application` and none of the offline/self-directed EI categories), while ATS template drift and non-standard recruiter emails risk noisy/duplicate entries or missed logs — [source: `specs/001-ei-job-search-log/data-model.md`] (confidence: medium).
- **Security surface area**: Ingesting untrusted HTML/text emails and OAuth refresh tokens expands the attack surface (XSS, prompt injection if using LLMs, token theft, accidental SIN ingestion from email signatures/bodies) — [source: `.specify/memory/constitution.md`] (confidence: medium).

## Gaps & Open Questions

- [NEEDS CLARIFICATION: Is there validated user demand from LogHunt's target EI claimants for email auto-logging over manual entry or a lightweight browser extension / `.eml` file drop?]
- [NEEDS CLARIFICATION: Would this feature target local-first client-side execution (e.g., browser-only Gmail OAuth / `.eml` import) or the optional v2 cloud backend?]
- [NEEDS CLARIFICATION: What is the acceptable recurring budget (if any) for Google OAuth CASA verification and/or LLM parsing API costs for a free open-source project?]
- [NEEDS CLARIFICATION: Which email providers (Gmail only vs. Outlook/IMAP) would be required to cover a meaningful share of EI claimants?]

## Sources

- `README.md` (local repository)
- `.specify/memory/constitution.md` (local repository)
- `.specify/assessments/loghunt/concept.md` (local repository)
- `.specify/assessments/loghunt/problem.md` (local repository)
- `.specify/assessments/loghunt/research.md` (local repository)
- `specs/001-ei-job-search-log/spec.md` (local repository)
- `specs/001-ei-job-search-log/data-model.md` (local repository)
- `specs/002-cloud-rbac-persistence/spec.md` (local repository)
- Web search summary: Google OAuth Gmail API restricted scope verification & CASA assessment costs (`google.dev`, `secusy.ai`, `aiemaily.com` via `search_web`; raw redirect URLs not fetched)
- Web search summary: Job application tracker email parsing vs. forwarding & browser extensions (`simplify.jobs`, `offboard.co`, `loopcv.pro`, `github.com`, `medium.com` via `search_web`; raw redirect URLs not fetched)
