# Quickstart & Validation Guide: Email Confirmation Forwarding

**Feature**: `008-email-confirmation-capture` | **Spec**: [spec.md](./spec.md) | **Data Model**: [data-model.md](./data-model.md) | **Contract**: [inbound-email-api.openapi.yaml](./contracts/inbound-email-api.openapi.yaml)

## Prerequisites

- Node.js 22+ and npm 10+
- Docker Compose (`infra/docker/docker-compose.yml`) for running `api-gateway`, `identity-service`, `records-service`, `audit-service`, and PostgreSQL locally
- Environment variables configured: `INBOUND_EMAIL_WEBHOOK_SECRET` and `INBOUND_EMAIL_DOMAIN`

## Automated Verification Commands

```bash
# Typecheck frontend, contracts, and all microservices
npm run typecheck

# Run unit and service contract tests (parser, SIN redaction, alias verification, draft lifecycle)
npm run test

# Run Playwright end-to-end tests (forwarding alias UI, staged draft review, confirm/dismiss)
npm run test:e2e
```

## End-to-End Validation Scenarios

1. **Enable Forwarding Alias**: Sign in to v2 cloud mode as a verified `claimant`, open Workspace Settings → Email Forwarding, enable a forwarding alias, and verify `GET /v2/auth/forwarding-alias` returns an active address.
2. **Auto-Log Complete Confirmation**: Send a signed `POST /v2/inbound/email` payload from the claimant's verified email with `spfPass: true`, `dkimPass: true`, and complete organization/role/date details → verify `202`, zero raw email content stored, and a new `JobSearchEntry` (`category: "job_application"`) appears in the log.
3. **Stage Incomplete or Duplicate Forward**: Send an inbound payload missing `position` or matching an existing `(organization, position, activityDate)` → verify a `StagedEmailDraft` appears under `GET /v2/records/email-drafts`, edit/confirm via `POST /v2/records/email-drafts/:id/confirm`, and verify the draft is deleted and `JobSearchEntry` is created.
4. **SIN Redaction & Privacy**: Send an inbound payload containing a 9-digit SIN in extracted fields → verify auto-logging is skipped, the SIN-containing field is stripped, `sinRedactedWarning: true` is set on the staged draft, and saving a SIN via confirm returns `400`.
5. **Unauthorized / Oversized Rejection**: Send an inbound payload with an invalid webhook secret (`401`), `> 1 MB` body (`413`), mismatched sender email, or revoked alias → verify zero drafts/entries are created and no account existence is leaked.
