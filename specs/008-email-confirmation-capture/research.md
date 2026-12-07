# Research & Technical Decisions: Email Confirmation Forwarding

**Feature**: `008-email-confirmation-capture` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

## Decisions

### 1. Inbound Email Transport & Webhook Boundary
- **Decision**: Expose an authenticated inbound email webhook endpoint on `api-gateway` (`POST /v2/inbound/email`) backed by a managed inbound mail provider (e.g., Cloudflare Email Routing Worker, Postmark Inbound, or SendGrid Inbound Parse) configured with a shared HMAC/bearer webhook secret.
- **Rationale**: Avoids running and hardening a public SMTP server on Cloud Run/GKE while leveraging provider-level SPF/DKIM verification, TLS, and payload size enforcement before traffic reaches LogHunt.
- **Alternatives considered**:
  - *Self-hosted SMTP listener*: High operational burden, spam/DDoS exposure, and port-25 hosting restrictions on managed cloud platforms.
  - *Direct Gmail/Outlook OAuth*: Rejected in assessment due to annual CASA costs ($499–$5,400+/year) and full-inbox privacy exposure.

### 2. Service Ownership & Inter-Service Flow (Zero Cross-DB Coupling)
- **Decision**:
  - `identity-service` owns `ForwardingAlias` (alias generation, rotation, disablement, and verified-email + alias lookup).
  - `records-service` owns `StagedEmailDraft` (AES-256-GCM field-encrypted pending drafts, 50-draft cap, 30-day TTL, duplicate detection against `JobSearchEntry`, and auto-logging vs. staging).
  - `api-gateway` authenticates the inbound webhook secret, enforces the 1 MB payload limit and rate limits, strips attachments, calls `identity-service` to verify `(alias, verifiedSenderEmail)`, and forwards the sanitized text/headers to `records-service` for extraction and persistence.
- **Rationale**: Preserves Constitution Principle IV (strict domain & database isolation across existing microservices) without introducing a fifth microservice.
- **Alternatives considered**:
  - *Dedicated `inbound-email-service`*: Adds deployment/infrastructure overhead for a feature whose core state belongs to user identity (`email` + alias) and claimant records (`JobSearchEntry` + `StagedEmailDraft`).

### 3. On-The-Fly Extraction, HTML Sanitization & SIN Redaction
- **Decision**: Perform deterministic, rule-based ATS/job-board extraction in memory inside `records-service` (stripping HTML tags via safe text extraction, decoding entities, extracting `organization`, `position`, `activityDate`, `contactMethod`, `outcome`, and `http:`/`https:`-only `jobUrl`), run the existing 9-digit SIN detector from `@loghunt/contracts` on all extracted fields, and immediately discard the raw email body/headers without logging or storing them.
- **Rationale**: Deterministic local extraction has zero external LLM API cost, zero third-party PII leakage, predictable sub-50ms latency, and full compliance with Constitution Principles I, II, and III.
- **Alternatives considered**:
  - *External LLM extraction API*: Introduces recurring per-email API costs, external PII transmission, and prompt-injection risks from untrusted email bodies.

### 4. Auto-Logging vs. Staged Drafts & SIN Handling
- **Decision**:
  - If all required `JobSearchEntry` fields (`organization`, `position`, `activityDate`) are extracted, pass schema validation, contain zero 9-digit SIN patterns, and do not match an existing entry (`organization` + `position` + `activityDate`, case-insensitive normalized), `records-service` immediately creates a `JobSearchEntry` (and emits a PII-free `audit-service` event).
  - If any extracted field contains a 9-digit SIN pattern, `records-service` strips/redacts that field, sets `sinRedactedWarning = true`, skips auto-logging, and stages a `StagedEmailDraft`.
  - If required fields are missing or a potential duplicate is detected, `records-service` stages a `StagedEmailDraft` (enforcing max 50 pending drafts per user and 30-day `expiresAt`).
- **Rationale**: Directly implements the clarified `spec.md` rules (`FR-005`, `FR-006`, `FR-007`, `FR-008`) while reusing `records-service` AES-256-GCM field encryption for all persisted draft fields.
- **Alternatives considered**:
  - *Rejecting the entire email on SIN detection*: User explicitly chose redacting the SIN-containing field and staging the remaining fields with a privacy warning.
