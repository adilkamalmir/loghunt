# Concept: Selective Email Confirmation Capture for Job Application Logging

- **Slug**: email
- **Created**: 2026-12-06T22:52:57-05:00
- **Recommended option**: Option A — Client-Side Email File / Paste Drop (with Option B as a viable v2 cloud-mode follow-on)

## Options

### Option A — Client-Side Email File / Paste Drop
- **Sketch**: Claimants drag-and-drop a downloaded confirmation email (`.eml`) or paste the confirmation email text into LogHunt in the browser. LogHunt extracts candidate details (organization, role, date, job link) locally on-device, enforces the mandatory SIN check, and opens a pre-filled draft entry for one-click review and save.
- **Appetite**: small
- **Trade-offs**: Works in both v1 local-first mode and v2 cloud mode; zero server-side PII, zero OAuth/CASA compliance cost, and $0 recurring infrastructure cost; works across all email providers. Sacrifices mobile convenience and requires manual copy-paste or `.eml` export per email.
- **Rabbit holes**: Over-engineering parsers for every ATS template or proprietary `.msg`/HTML edge case instead of simple local extraction plus user review.

### Option B — Managed Inbound Email Forwarding (v2 Cloud Mode)
- **Sketch**: Opt-in v2 cloud users forward confirmation emails (manually or via their own inbox filter rules) to a LogHunt-managed forwarding address (either a per-user secret alias or verified-sender routing). An inbound mail handler verifies the sender/alias, extracts job application fields, runs the mandatory SIN check, discards the raw email immediately without persisting it, and stages a draft entry in the user's cloud-synced LogHunt workspace for review.
- **Appetite**: medium
- **Trade-offs**: Eliminates inbox OAuth and Google CASA assessments ($0 CASA fee) while giving users strict per-email control and easy forwarding from any email app (including mobile). Sacrifices v1 local-first compatibility (requires a v2 cloud account and backend inbound-mail service), introduces PII-in-transit and spoofed-sender/spam risks, and adds recurring inbound-mail hosting/operational overhead for a free open-source project.
- **Rabbit holes**: Running a custom SMTP server instead of a managed inbound webhook; parsing complex multi-message forward chains and attachments; auto-committing entries without a user review step (risking false positives or accidental SIN ingestion); weak sender/alias verification allowing forged entries.

### Option C — Do Nothing (Keep Manual Logging & Email Folders)
- **Sketch**: Do not add email capture or forwarding. Claimants continue logging entries manually in LogHunt while retaining confirmation emails in their own inbox folders as secondary audit proof.
- **Appetite**: small
- **Trade-offs**: Zero engineering, operational, or security cost, and avoids email-parsing complexity entirely. Leaves high-volume online applicants with manual transcription friction.
- **Rabbit holes**: None.

## Recommendation

Recommend **Option A — Client-Side Email File / Paste Drop** as the primary concept, with **Option B — Managed Inbound Email Forwarding** as a viable `medium`-appetite extension strictly for opt-in v2 cloud-mode users if maintainers accept the recurring inbound-mail operational cost.

Both options avoid the prohibitive OAuth/CASA burden ($499–$5,400+/year) and full-inbox privacy exposure of direct inbox OAuth. Option A is recommended first because it works for every LogHunt user (including v1 local-first), keeps raw email content strictly on-device, and costs $0 to operate; Option B solves the mobile/one-tap forwarding friction for v2 cloud users once a hosted inbound-mail channel is justified.

## Out of Scope (for the recommended option)

- Direct OAuth, IMAP, or background access to any user's live email inbox.
- Persisting raw email bodies, headers, or attachments on any server.
- Unattended auto-saving without user review/confirmation (to prevent false positives and accidental SIN ingestion).
- Tracking non-emailed EI activity categories (networking, phone calls, job fairs, etc.).

## Assumptions to Validate

- Users find pasting confirmation text or dropping `.eml` files meaningfully faster than manual entry (or, for Option B, are willing to create a v2 cloud account and forward emails to a managed address).
- Staged user review catches extraction errors, duplicates, and accidental SINs in email signatures/bodies.
- For Option B, a low-cost/free-tier inbound email webhook can enforce strict SPF/DKIM/alias verification and size/rate limits without exposing user PII in logs.
