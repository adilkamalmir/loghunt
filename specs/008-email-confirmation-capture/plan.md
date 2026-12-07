# Implementation Plan: Email Confirmation Forwarding for Job Application Logging

**Branch**: `008-email-confirmation-capture` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/008-email-confirmation-capture/spec.md`

## Summary

Add an opt-in managed inbound email forwarding capability for v2 cloud-synced claimants. Claimants enable and manage a rotatable per-user forwarding alias in `identity-service`, forward job application confirmation emails from their verified account email to an authenticated `api-gateway` inbound webhook (`POST /v2/inbound/email`), and have `records-service` extract application fields in memory, strip/redact any 9-digit SIN patterns, discard the raw email immediately, and either auto-log complete unique entries as `JobSearchEntry` or stage incomplete/duplicate/SIN-redacted forwards as encrypted `StagedEmailDraft` records (max 50 pending, 30-day TTL) for user review.

## Technical Context

**Language/Version**: TypeScript 5.8, Node.js 22+ (backend microservices & shared contracts), React 19 (frontend)

**Primary Dependencies**: Fastify 5 (`api-gateway`, `identity-service`, `records-service`), PostgreSQL (`pg`), Zod 4 (`@loghunt/contracts`), Tailwind CSS 4

**Storage**: PostgreSQL (per-service isolated schemas: `forwarding_aliases` in `identity-service`, `staged_email_drafts` with AES-256-GCM field encryption in `records-service`); zero raw email persistence

**Testing**: Vitest (unit & service contract tests), Playwright (E2E tests)

**Target Platform**: Linux containers (Docker Compose / GCP Cloud Run) for backend; modern web browsers (GitHub Pages SPA) for frontend

**Project Type**: Multi-service web application (static React SPA + Fastify microservices)

**Performance Goals**: Inbound webhook extraction and auto-log/stage decision under 200 ms p95; UI draft review/confirm under 30 seconds end-to-end

**Constraints**: Max 1 MB inbound email payload; attachments stripped; max 50 pending staged drafts per user; 30-day draft expiration; zero raw email persistence; zero PII in logs/audit streams; permanent 9-digit SIN prohibition

**Scale/Scope**: Extends 3 existing backend services (`api-gateway`, `identity-service`, `records-service`), `@loghunt/contracts`, and the React frontend settings/draft-review UI

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

1. **I. Security-First Architecture**: PASS (Pre & Post Design) — Inbound webhook requires shared secret (`X-LogHunt-Inbound-Secret`), per-user secret alias + verified account email match + SPF/DKIM pass, rate limiting, and non-leaking `202` responses on alias/sender mismatch.
2. **II. User Privacy & Data Protection**: PASS (Pre & Post Design) — Raw email bodies, headers, and attachments are discarded immediately after in-memory extraction; `StagedEmailDraft` fields are AES-256-GCM encrypted at rest; 9-digit SIN patterns are stripped/redacted with `sinRedactedWarning` and never auto-logged; zero PII in logs/audit events; v1 local-first zero-server-PII mode remains untouched.
3. **III. Strict Input Validation**: PASS (Pre & Post Design) — 1 MB payload cap, attachment stripping, HTML sanitization, `http:`/`https:`-only `jobUrl` validation, and Zod schema validation in `@loghunt/contracts` at every service boundary.
4. **IV. Microservice Architecture**: PASS (Pre & Post Design) — `identity-service` owns `ForwardingAlias`, `records-service` owns `StagedEmailDraft` and `JobSearchEntry`, `api-gateway` orchestrates inbound auth/rate-limiting/routing; zero cross-service database coupling.
5. **V. Authentication & RBAC**: PASS (Pre & Post Design) — Alias management and draft review/confirm endpoints require `claimant` JWT + object-level `userId` ownership checks; `admin` role remains blocked (`403`) from claimant records and drafts.
6. **VI. Comprehensive Documentation**: PASS (Pre & Post Design) — OpenAPI contract (`contracts/inbound-email-api.openapi.yaml`), `data-model.md`, and `quickstart.md` produced; service READMEs and ADRs to be updated during implementation.

## Project Structure

### Documentation (this feature)

```text
specs/008-email-confirmation-capture/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── inbound-email-api.openapi.yaml
└── checklists/
    └── requirements.md
```

### Source Code (repository root)

```text
packages/contracts/src/
├── domain.ts            # ForwardingAlias, StagedEmailDraft, InboundEmailPayload Zod schemas
└── security.ts          # Existing SIN detection & URL sanitization helpers

services/identity-service/src/
├── db.ts                # forwarding_aliases table & alias lifecycle queries
└── routes/              # GET/POST/DELETE forwarding-alias & internal alias+sender verification

services/records-service/src/
├── db.ts                # staged_email_drafts table (encrypted fields, 50-cap, 30d TTL)
├── emailExtractor.ts    # Deterministic ATS/job-board HTML-to-text parser & SIN redactor
└── routes/              # Inbound process, list drafts, confirm draft, dismiss draft

services/api-gateway/src/
└── routes.ts            # /v2/auth/forwarding-alias, /v2/records/email-drafts/*, /v2/inbound/email

src/
├── components/          # ForwardingAliasSettings, StagedDraftsPanel / DraftReviewModal
└── storage/             # Cloud API client methods for alias & staged drafts
```

**Structure Decision**: Reuse the existing `@loghunt/contracts` shared package, `api-gateway`, `identity-service`, `records-service`, and React `src/` frontend without adding new microservices.

## Complexity Tracking

No constitution violations. All gates pass without exceptions.
