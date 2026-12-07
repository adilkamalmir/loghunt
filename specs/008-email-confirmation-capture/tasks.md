---

description: "Task list for Email Confirmation Forwarding for Job Application Logging"
---

# Tasks: Email Confirmation Forwarding for Job Application Logging

**Input**: Design documents from `/specs/008-email-confirmation-capture/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/inbound-email-api.openapi.yaml`, `quickstart.md`

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., `US1`, `US2`, `US3`)
- Include exact file paths and `data-model.md` `Entity.field` citations where constrained fields are implemented.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Environment configuration and shared contract definitions

- [X] T001 Add `INBOUND_EMAIL_WEBHOOK_SECRET` and `INBOUND_EMAIL_DOMAIN` configuration examples in `infra/docker/.env.example`
- [X] T002 [P] Define Zod schemas for `ForwardingAliasResponse`, `StagedEmailDraft`, `ConfirmDraftRequest`, and `InboundEmailPayload` (citing `data-model.md` `InboundEmailPayload.recipientAlias`, `InboundEmailPayload.senderEmail`, `InboundEmailPayload.spfPass`, `InboundEmailPayload.dkimPass`, `InboundEmailPayload.subject`, `InboundEmailPayload.receivedAt`, `InboundEmailPayload.textBody`, `InboundEmailPayload.htmlBody`) in `packages/contracts/src/domain.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schemas and shared extraction/crypto foundations required before user stories

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T003 Add `forwarding_aliases` PostgreSQL table and migration DDL (citing `data-model.md` `ForwardingAlias.id`, `ForwardingAlias.userId`, `ForwardingAlias.aliasToken`, `ForwardingAlias.status`, `ForwardingAlias.createdAt`, `ForwardingAlias.revokedAt`) in `services/identity-service/src/db.ts`
- [X] T004 [P] Add `staged_email_drafts` PostgreSQL table and migration DDL with AES-256-GCM encrypted text columns (citing `data-model.md` `StagedEmailDraft.id`, `StagedEmailDraft.userId`, `StagedEmailDraft.activityDate`, `StagedEmailDraft.organization`, `StagedEmailDraft.position`, `StagedEmailDraft.contactMethod`, `StagedEmailDraft.outcome`, `StagedEmailDraft.jobUrl`, `StagedEmailDraft.contactInfo`, `StagedEmailDraft.notes`, `StagedEmailDraft.duplicateWarning`, `StagedEmailDraft.sinRedactedWarning`, `StagedEmailDraft.missingFields`, `StagedEmailDraft.createdAt`, `StagedEmailDraft.expiresAt`) in `services/records-service/src/db.ts`
- [X] T005 [P] Implement deterministic HTML-to-text sanitization and ATS/job-board field extraction helper (`emailExtractor.ts`) producing candidate `StagedEmailDraft` fields without storing raw email bodies in `services/records-service/src/emailExtractor.ts`

**Checkpoint**: Foundation ready — user story implementation can now begin

---

## Phase 3: User Story 1 - Forward a Confirmation Email to Auto-Log or Stage an Application (Priority: P1) 🎯 MVP

**Goal**: Enable claimants to manage a per-user forwarding alias, forward confirmation emails to auto-log complete unique applications, or review/confirm staged drafts when fields are missing.

**Independent Test**: Enable a forwarding alias as a verified `claimant`, post a valid inbound confirmation email from the verified account email, verify complete entries auto-log as `JobSearchEntry`, and verify incomplete forwards stage a `StagedEmailDraft` that can be edited and confirmed via the UI.

- [X] T006 [P] [US1] Implement `ForwardingAlias` repository methods (get active, enable/rotate transactionally, revoke) in `services/identity-service/src/db.ts`
- [X] T007 [US1] Add claimant routes `GET/POST/DELETE /forwarding-alias` and internal `POST /internal/forwarding-alias/verify` in `services/identity-service/src/routes/forwardingAlias.ts` and register them in `services/identity-service/src/app.ts`
- [X] T008 [P] [US1] Implement `StagedEmailDraft` repository methods (create with 50-draft cap and 30-day `expiresAt`, list non-expired by `userId`, confirm-and-delete transactionally into `JobSearchEntry`, dismiss) in `services/records-service/src/db.ts`
- [X] T009 [US1] Implement inbound email processing route (`POST /internal/inbound-email`) in `services/records-service/src/routes/emailDrafts.ts` to auto-log complete unique confirmations or stage a `StagedEmailDraft` when required fields are missing, plus `GET /email-drafts`, `POST /email-drafts/:draftId/confirm`, and `DELETE /email-drafts/:draftId`, registered in `services/records-service/src/app.ts`
- [X] T010 [US1] Wire `/v2/auth/forwarding-alias`, `/v2/records/email-drafts/*`, and `/v2/inbound/email` proxy/orchestration routes in `services/api-gateway/src/routes.ts`
- [X] T011 [P] [US1] Add cloud API client methods for forwarding alias management and staged draft list/confirm/dismiss in `src/storage/cloudClient.ts`
- [X] T012 [US1] Build `ForwardingAliasSettings` and `StagedEmailDraftsPanel` React components (with edit/confirm/dismiss draft review form) in `src/components/ForwardingAliasSettings.tsx` and `src/components/StagedEmailDraftsPanel.tsx` and integrate into `src/App.tsx`

**Checkpoint**: User Story 1 is functional and independently testable end-to-end

---

## Phase 4: User Story 2 - Reject Unauthorized, Oversized, or Malformed Inbound Emails (Priority: P2)

**Goal**: Harden the public inbound email webhook against unauthorized senders, spoofed aliases, oversized payloads, attachments, and abuse.

**Independent Test**: Send inbound requests with an invalid `X-LogHunt-Inbound-Secret` (`401`), `> 1 MB` payload (`413`), missing `spfPass`/`dkimPass`, mismatched sender email, or revoked alias, and verify zero drafts/entries are created and no account existence is disclosed.

- [X] T013 [P] [US2] Enforce `X-LogHunt-Inbound-Secret` constant-time verification, 1 MB (`1,048,576` bytes) body size cap (`413`), attachment stripping, and per-IP/per-alias rate limiting (`429`) on `POST /v2/inbound/email` in `services/api-gateway/src/routes.ts`
- [X] T014 [US2] Enforce strict `InboundEmailPayload.spfPass === true`, `InboundEmailPayload.dkimPass === true`, active `ForwardingAlias.status`, and verified account email match with non-leaking `202` responses on mismatch in `services/identity-service/src/routes/forwardingAlias.ts` and `services/api-gateway/src/routes.ts`
- [X] T015 [US2] Add safe `http:`/`https:`-only `jobUrl` filtering and HTML script/tag stripping unit tests in `tests/unit/emailExtractor.test.ts`

**Checkpoint**: User Stories 1 and 2 both work independently

---

## Phase 5: User Story 3 - Privacy Safeguards & Duplicate Awareness (Priority: P3)

**Goal**: Prevent SIN persistence via field-level redaction + staged privacy warnings and route potential duplicates to the staged review queue.

**Independent Test**: Forward an email containing a 9-digit SIN pattern (verify SIN-containing field is stripped, `sinRedactedWarning: true` is set, and auto-logging is skipped) and forward a confirmation matching an existing entry's `(organization, position, activityDate)` (verify `duplicateWarning: true` stages a draft).

- [X] T016 [P] [US3] Integrate `@loghunt/contracts` 9-digit SIN detection into `services/records-service/src/emailExtractor.ts` to strip/redact SIN-containing fields and set `StagedEmailDraft.sinRedactedWarning` (`data-model.md`)
- [X] T017 [US3] Implement normalized case-insensitive `(organization, position, activityDate)` duplicate detection against `JobSearchEntry` in `services/records-service/src/db.ts` and route matches to `StagedEmailDraft` with `StagedEmailDraft.duplicateWarning = true` (`data-model.md`) in `services/records-service/src/routes/emailDrafts.ts`
- [X] T018 [US3] Display `sinRedactedWarning` and `duplicateWarning` banners in `src/components/StagedEmailDraftsPanel.tsx` and enforce client-side SIN blocking on confirm

**Checkpoint**: All three user stories are independently functional

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, audit logging verification, and end-to-end validation

- [X] T019 [P] Emit PII-free audit events to `audit-service` on alias enable/rotate/disable and auto-logged/confirmed entries in `services/identity-service/src/routes/forwardingAlias.ts` and `services/records-service/src/routes/emailDrafts.ts`
- [X] T020 [P] Update service READMEs (`services/api-gateway/README.md`, `services/identity-service/README.md`, `services/records-service/README.md`) and add ADR for managed inbound forwarding in `docs/adr/`
- [X] T021 Add Playwright E2E test covering forwarding alias setup, staged draft review, SIN warning, and confirm/dismiss flows in `tests/e2e/email-forwarding.spec.ts`
- [X] T022 Run `npm run typecheck`, `npm run test`, `npm run test:e2e`, and `quickstart.md` validation scenarios

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Starts immediately.
- **Foundational (Phase 2)**: Depends on Phase 1 completion — BLOCKS all user stories.
- **User Stories (Phases 3–5)**: Depend on Phase 2 completion. Can run sequentially (`P1 → P2 → P3`) or in parallel where files do not conflict.
- **Polish (Phase 6)**: Depends on Phases 3–5 completion.

### Parallel Opportunities

- `T001` and `T002` (Setup) can run in parallel.
- `T003`, `T004`, and `T005` (Foundational) can run in parallel across `identity-service` and `records-service`.
- Within `US1`, `T006` (`identity-service`), `T008` (`records-service`), and `T011` (`src/storage/`) can run in parallel.
- Within `Phase 6`, `T019` and `T020` can run in parallel.

---

## Parallel Example: User Story 1

```bash
# Run independent service/storage tasks in parallel:
Task: "T006 [P] [US1] Implement ForwardingAlias repository methods in services/identity-service/src/db.ts"
Task: "T008 [P] [US1] Implement StagedEmailDraft repository methods in services/records-service/src/db.ts"
Task: "T011 [P] [US1] Add cloud API client methods in src/storage/cloudClient.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (Setup) + Phase 2 (Foundational).
2. Complete Phase 3 (User Story 1: Alias management + inbound auto-log/stage + draft review UI).
3. Validate User Story 1 independently before hardening (US2) and privacy/duplicate enhancements (US3).

---

## Phase 7: Convergence

- [X] T023 Update `services/api-gateway/README.md`, `services/identity-service/README.md`, and `services/records-service/README.md` to document forwarding-alias, staged-draft, and inbound-email endpoints and `INBOUND_EMAIL_WEBHOOK_SECRET` / `INBOUND_EMAIL_DOMAIN` config per Constitution VI / T020 (partial)
- [X] T024 Implement a concrete inbound email bridge/adapter and deployment runbook (supporting Gmail API + Cloud Pub/Sub push or transactional SMTP inbound provider forwarding to `POST /api/v1/inbound/email`) in `infra/` and `docs/runbooks/` per plan: Inbound Email Transport (missing)
- [X] T025 Add per-alias (`recipientAlias`) rate-limiting key/enforcement alongside per-IP rate limiting on `POST /api/v1/inbound/email` in `services/api-gateway/src/routes.ts` per FR-008 / T013 (partial)
- [X] T026 Align `specs/008-email-confirmation-capture/contracts/inbound-email-api.openapi.yaml` paths (`/api/v1/...`) with `services/api-gateway/src/routes.ts` per Constitution VI (partial)

---

## Phase 8: Convergence

- [X] T027 Add OAuth2 refresh-token exchange (`GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`) and in-memory access-token caching to `infra/inbound-email-bridge/gmail-pubsub-handler.mjs` per plan: Inbound Email Transport / T024 (partial)
- [X] T028 Add authenticated `POST /renew-watch` endpoint (protected by `X-LogHunt-Inbound-Secret`) in `infra/inbound-email-bridge/gmail-pubsub-handler.mjs` calling Gmail `users.watch()` on `projects/sylvan-cycle-424700-c4/topics/loghunt-gmail-inbound` per T024 / runbook (missing)
- [X] T029 Update `docs/runbooks/inbound-email-forwarding.md` with exact `gcloud scheduler jobs create http` and OAuth refresh secret commands for `loghunt-inbound-bridge` per Constitution VI (partial)
- [X] T030 Deploy updated `loghunt-inbound-bridge` to Cloud Run, enable `gmail.googleapis.com` & `cloudscheduler.googleapis.com`, configure Gmail OAuth secrets (when provided), and create the 6-day Cloud Scheduler renewal job per T024 (missing)
