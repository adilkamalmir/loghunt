# ADR 0005: Managed Inbound Email Forwarding for v2 Cloud Claimants

- **Status**: Accepted
- **Date**: 2026-12-06
- **Feature**: `008-email-confirmation-capture`

## Context

Claimants wanted automated logging of job application confirmation emails without manually transcribing fields. Direct inbox OAuth (`gmail.readonly`) was rejected due to recurring annual Google CASA security assessments ($499–$5,400+/year) and broad personal inbox privacy exposure.

## Decision

Implement an opt-in **Managed Inbound Email Forwarding** pipeline for v2 cloud-synced claimants:
- `identity-service` manages rotatable per-user `ForwardingAlias` tokens and verifies `(aliasToken, verifiedSenderEmail)`.
- `api-gateway` exposes `POST /api/v1/inbound/email` protected by `X-LogHunt-Inbound-Secret`, a 1 MB payload cap, attachment stripping, rate limiting, and `spfPass && dkimPass` enforcement.
- `records-service` extracts fields deterministically in memory, strips/redacts 9-digit SIN patterns, immediately discards raw email bodies/headers, and either auto-logs complete unique `JobSearchEntry` records or stages encrypted `StagedEmailDraft` records (max 50 pending, 30-day TTL).

## Consequences

- Zero inbox OAuth scopes and zero annual CASA fees.
- Local-first v1 mode remains untouched with zero server-side PII.
- Requires an external inbound email provider/worker (e.g., Cloudflare Email Routing or Postmark Inbound) configured with `INBOUND_EMAIL_WEBHOOK_SECRET` and `INBOUND_EMAIL_DOMAIN` in production.
