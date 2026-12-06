---

description: "Actionable, dependency-ordered task list for Local-First Service Canada EI Job Search Log (LogHunt v1)"
---

# Tasks: Local-First Service Canada EI Job Search Log

**Input**: Design documents from `/specs/001-ei-job-search-log/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/portable-backup.schema.json`, `contracts/audit-export-contract.md`, `quickstart.md`, `.specify/memory/constitution.md` (v1.1.0)

**Tests**: Included per LogHunt Constitution v1.1.0 Development Workflow & Quality Gates (Gate 3: automated schema validation, boundary, injection, and privacy tests; Gate 4: contract verification).

**Organization**: Tasks are grouped by user story (US1–US4 in priority order) so each increment can be implemented, tested, and demonstrated independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label (`[US1]`, `[US2]`, `[US3]`, `[US4]`) — used in user story phases only
- Every task includes exact file paths and cites `specs/001-ei-job-search-log/data-model.md` using `Entity.field` for all constrained fields

## Path Conventions

- Single-project static web application at repository root: `src/`, `public/`, `tests/`, `docs/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize the Vite + React + TypeScript + Tailwind toolchain, testing runners, security headers, and project skeleton.

- [X] T001 Initialize Vite 6 + React 19 + TypeScript 5 project with pinned dependencies (`react`, `react-dom`, `zod`, `jspdf`, `jspdf-autotable`, `tailwindcss`, `@tailwindcss/vite`, `vite-plugin-pwa`, `vitest`, `@testing-library/react`, `@testing-library/user-event`, `jsdom`, `fake-indexeddb`, `@playwright/test`) in `package.json` and `vite.config.ts`
- [X] T002 [P] Configure strict TypeScript, Vitest (`jsdom` + `fake-indexeddb`), and Playwright (desktop `1280x800` and mobile `360x800` viewports) in `tsconfig.json`, `vitest.config.ts`, `tests/setup.ts`, and `playwright.config.ts`
- [X] T003 [P] Create application shell HTML with strict production Content Security Policy (`connect-src 'none'`, `script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), Tailwind CSS v4 stylesheet, and static offline PWA manifest + icons in `index.html`, `src/index.css`, `public/manifest.webmanifest`, and `public/icons/icon.svg`
- [X] T004 [P] Scaffold source, test, and ADR directory layout (`src/domain/`, `src/storage/`, `src/export/`, `src/components/`, `tests/unit/`, `tests/contract/`, `tests/integration/`, `tests/e2e/`, `docs/adr/`) and wire root mount in `src/main.tsx`
- [X] T005 [P] Add npm scripts (`dev`, `build`, `preview`, `typecheck`, `test`, `test:e2e`, `audit`) in `package.json` and verify baseline `npm run typecheck` and `npm audit --audit-level=moderate`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core domain models, allow-list validation & SIN guardrail, local IndexedDB persistence with in-memory fallback, and shared UI primitives required by all user stories.

**⚠️ CRITICAL**: No user story implementation begins until this phase is complete.

- [X] T006 Define domain TypeScript interfaces and enumeration types (`ActivityCategory`, `ContactMethod`, `ActivityOutcome`, `JobSearchEntry`, `WorkspaceMeta`, `AuditExportRequest`, `PortableBackupEnvelope`, `ActivitySummary`) in `src/domain/types.ts` per `specs/001-ei-job-search-log/data-model.md`
- [X] T007 [P] Define Service Canada allow-list constants, human-readable labels, employer-facing category sets, and field/import limits in `src/domain/constants.ts` per `specs/001-ei-job-search-log/data-model.md`
- [X] T008 Implement Zod allow-list schemas, calendar date validator, safe `http`/`https`-only URL validator, and Canadian 9-digit SIN pattern detector in `src/domain/validation.ts` enforcing canonical definitions in `specs/001-ei-job-search-log/data-model.md` for `JobSearchEntry.id`, `JobSearchEntry.activityDate`, `JobSearchEntry.category`, `JobSearchEntry.organization`, `JobSearchEntry.position`, `JobSearchEntry.contactMethod`, `JobSearchEntry.contactMethodDetail`, `JobSearchEntry.contactInfo`, `JobSearchEntry.jobUrl`, `JobSearchEntry.outcome`, `JobSearchEntry.notes`, `JobSearchEntry.createdAt`, `JobSearchEntry.updatedAt`, `AuditExportRequest.claimantName`, `AuditExportRequest.startDate`, `AuditExportRequest.endDate`, `PortableBackupEnvelope.app`, `PortableBackupEnvelope.schemaVersion`, `PortableBackupEnvelope.exportedAt`, and `PortableBackupEnvelope.entries`
- [X] T009 [P] Define `EntryStore` persistence port interface (`StorageMode`, `ImportResult`, `EntryStore`) in `src/storage/entryStore.ts` per `specs/001-ei-job-search-log/contracts/audit-export-contract.md`
- [X] T010 Implement native browser IndexedDB repository (`IndexedDbEntryStore`) with object stores `entries` (index `by_date`) and `workspace_meta` enforcing `WorkspaceMeta.key`, `WorkspaceMeta.lastBackupAt`, `WorkspaceMeta.changesSinceBackup`, and `WorkspaceMeta.schemaVersion` per `specs/001-ei-job-search-log/data-model.md` in `src/storage/indexedDbStore.ts`
- [X] T011 [P] Implement graceful in-memory fallback (`MemoryEntryStore`) and storage-probe factory (`createEntryStore`) handling blocked/quota-exceeded IndexedDB in `src/storage/memoryStore.ts` and `src/storage/entryStore.ts`
- [X] T012 [P] Implement reusable accessible confirmation modal (`ConfirmDialog`) and responsive application shell (`Layout` with local-only privacy indicator, offline status notice, and degraded-storage warning banner) in `src/components/ConfirmDialog.tsx` and `src/components/Layout.tsx`
- [X] T013 [P] Write foundational unit and integration tests for Zod allow-list validation, SIN pattern detection (including 10-digit North American phone number non-false-positive checks), URL scheme rejection, `IndexedDbEntryStore` CRUD/transactions, and `MemoryEntryStore` fallback in `tests/unit/validation.test.ts` and `tests/integration/storage.test.ts`

**Checkpoint**: Foundation verified — all user story phases can now proceed.

---

## Phase 3: User Story 1 - Record and Manage Daily EI Job Search Activities (Priority: P1) 🎯 MVP

**Goal**: Enable EI claimants to immediately record, view, search, filter, edit, and delete daily job search activities across all 8 Service Canada qualifying categories with zero account creation, strict input validation, SIN blocking, and local device persistence.

**Independent Test**: Open the app in a fresh browser session on desktop and mobile, create both a Job Application entry and a non-application qualifying activity (without a forced employer name), edit and delete entries with confirmation, reload the browser to confirm local persistence, verify invalid dates/URLs/SIN patterns are rejected while preserving form input, and confirm zero outgoing network requests carry user data.

### Implementation & Verification for User Story 1

- [X] T014 [P] [US1] Implement `EntryForm` component (add/edit modes, category-aware labels and conditional required fields, preserved form state on error, inline field validation, and live SIN privacy guardrail) in `src/components/EntryForm.tsx` enforcing `JobSearchEntry.activityDate`, `JobSearchEntry.category`, `JobSearchEntry.organization`, `JobSearchEntry.position`, `JobSearchEntry.contactMethod`, `JobSearchEntry.contactMethodDetail`, `JobSearchEntry.contactInfo`, `JobSearchEntry.jobUrl`, `JobSearchEntry.outcome`, and `JobSearchEntry.notes` per `specs/001-ei-job-search-log/data-model.md`
- [X] T015 [P] [US1] Implement `EntryList` component (chronological newest-first/oldest-first sort toggle, keyword search, date-range/category/outcome filters, safe plain-text rendering, safe `http`/`https` external link handling, edit action, and delete confirmation via `ConfirmDialog`) in `src/components/EntryList.tsx`
- [X] T016 [US1] Wire `EntryStore`, `Layout`, `EntryForm`, and `EntryList` into `src/App.tsx` with zero-account immediate access, reload persistence, and fail-closed non-leaking error banners (depends on T014, T015)
- [X] T017 [P] [US1] Write UI integration tests for US1 covering zero-account create/edit/delete, non-application category optional employer, search/filtering, reload persistence, validation error preservation, and SIN blocking in `tests/integration/entryManagement.test.tsx`
- [X] T018 [US1] Write Playwright E2E test for US1 verifying desktop and mobile entry logging, reload persistence, edit/delete confirmation, and zero outgoing network requests carrying user data in `tests/e2e/us1-daily-logging.spec.ts`

**Checkpoint**: User Story 1 is a complete, independently testable MVP.

---

## Phase 4: User Story 2 - Generate an Audit-Ready Service Canada Template Export (Priority: P1)

**Goal**: Automatically populate a clean, unencrypted, MSCA-ready (<5 MB) Service Canada Job Search Record PDF template and formula-safe CSV spreadsheet from all logged entries or an inclusive claim date range, including a blank handwritten SIN box without ever storing a SIN.

**Independent Test**: Populate entries across multiple dates and categories, open Audit Export, filter by date range, optionally enter a transient display name, generate both the PDF and CSV exports, and verify chronological oldest-to-newest ordering, unencrypted PDF output under 5 MB (including a 500-entry benchmark completing in <3s), blank handwritten SIN box, repeated multi-page table headers, and CSV formula-injection neutralization.

### Implementation & Verification for User Story 2

- [X] T019 [P] [US2] Implement RFC 4180 CSV serializer with OWASP formula-injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r` prefixing) and exact Service Canada column headers in `src/export/auditCsv.ts` per `specs/001-ei-job-search-log/contracts/audit-export-contract.md`
- [X] T020 [P] [US2] Implement Service Canada Audit Template PDF builder (`jsPDF` + `jspdf-autotable`, unencrypted Landscape US Letter, core Helvetica font, header summary with optional transient `AuditExportRequest.claimantName` per `specs/001-ei-job-search-log/data-model.md`, blank handwritten SIN box, chronological table with repeated headers, `Page X of Y` footer, and byte-size check against MSCA 5 MB threshold) in `src/export/auditPdf.ts` per `specs/001-ei-job-search-log/contracts/audit-export-contract.md`
- [X] T021 [US2] Implement `AuditExportModal` component validating `AuditExportRequest.claimantName`, `AuditExportRequest.startDate`, and `AuditExportRequest.endDate` per `specs/001-ei-job-search-log/data-model.md`, blocking empty-match exports, showing live MSCA file-size feedback/splitting warning, and triggering PDF/CSV downloads in `src/components/AuditExportModal.tsx` and wire into `src/App.tsx` (depends on T019, T020)
- [X] T022 [P] [US2] Write unit tests for CSV headers, RFC 4180 quoting/newlines, chronological ordering, and OWASP formula-injection neutralization in `tests/unit/auditCsv.test.ts`
- [X] T023 [P] [US2] Write integration and benchmark tests for Audit Template PDF export verifying unencrypted PDF trailer, header/table content, blank SIN box, optional transient claimant name, and 500-entry export staying <5 MB and completing in <3 seconds in `tests/integration/auditExport.test.ts`
- [X] T024 [US2] Write Playwright E2E test for US2 verifying filtered date-range Audit Template PDF and CSV downloads and empty-range validation in `tests/e2e/us2-audit-export.spec.ts`

**Checkpoint**: User Stories 1 and 2 together deliver the full daily logging + Service Canada audit export workflow.

---

## Phase 5: User Story 3 - Back Up, Restore, and Manage Records Across the 6-Year Retention Window (Priority: P2)

**Goal**: Protect 6-year user-owned durability and future v2 migration via schema-versioned (`1.0.0`) portable backup export/import (idempotent Merge and confirmed Replace), non-blocking backup reminders, atomic rejection of malformed files, and confirmed Clear All Local Data.

**Independent Test**: Export a portable backup file, confirm it validates against `contracts/portable-backup.schema.json`, clear all local data with confirmation, restore the backup, re-import in Merge mode to confirm zero duplicates, upload malformed/oversized/SIN-bearing files to verify atomic rejection without modifying existing records, and verify backup reminder state updates.

### Implementation & Verification for User Story 3

- [X] T025 [US3] Implement portable backup serializer and strict fail-closed importer (enforcing 5 MB upload size cap, JSON parsing guard, unique entry IDs, SIN scan, and canonical rules in `specs/001-ei-job-search-log/data-model.md` for `PortableBackupEnvelope.app`, `PortableBackupEnvelope.schemaVersion`, `PortableBackupEnvelope.exportedAt`, and `PortableBackupEnvelope.entries`, matching `specs/001-ei-job-search-log/contracts/portable-backup.schema.json`) in `src/export/portableBackup.ts`
- [X] T026 [US3] Implement `BackupPanel` component (Download Backup updating `WorkspaceMeta.lastBackupAt` and `WorkspaceMeta.changesSinceBackup` per `specs/001-ei-job-search-log/data-model.md`, validated import preview showing total/new/duplicate counts, Merge vs. Replace selection with `ConfirmDialog`, and Clear All Local Data with explicit confirmation and backup reminder) in `src/components/BackupPanel.tsx` (depends on T025)
- [X] T027 [US3] Wire `BackupPanel` and backup-reminder status state transitions (`Clean`, `Unbacked-up`, `Stale Backup`, `Up-to-date` per `specs/001-ei-job-search-log/data-model.md`) into `src/App.tsx` (depends on T026)
- [X] T028 [P] [US3] Write contract tests verifying exported backup payloads against `specs/001-ei-job-search-log/contracts/portable-backup.schema.json` and rejecting malformed JSON, unsupported `schemaVersion`, oversized (>5 MB) payloads, duplicate IDs, and SIN-containing entries in `tests/contract/portableBackup.contract.test.ts`
- [X] T029 [P] [US3] Write integration tests covering export/import round-trip, idempotent repeated Merge, Replace with confirmation, atomic preservation on invalid upload, backup reminder counter resets, and Clear All Local Data in `tests/integration/backupRestore.test.tsx`
- [X] T030 [US3] Write Playwright E2E test for US3 verifying backup download, Clear All Local Data, backup restore, idempotent Merge, and malformed file rejection in `tests/e2e/us3-backup-restore.spec.ts`

**Checkpoint**: User Stories 1, 2, and 3 are independently functional and durable across 6-year offline archiving.

---

## Phase 6: User Story 4 - Review Activity Summary and Service Canada Compliance Guidance (Priority: P3)

**Goal**: Provide claimants with real-time 7-day, 14-day, total, days-since-last, and category breakdown summaries alongside a plain-language Service Canada EI Record-Keeping Guide, clear non-affiliation/non-legal-advice disclaimers, responsive 360px+ mobile ergonomics, and verified offline operation.

**Independent Test**: Log entries across varied dates and categories, verify live summary counts and category breakdown, open the EI Record-Keeping Guide to inspect all 8 categories, 6-year retention rule, MSCA upload limits, and disclaimers, verify 360px mobile layout has zero horizontal form overflow, and confirm adding entries and exporting PDF/CSV/backups work offline after initial load.

### Implementation & Verification for User Story 4

- [X] T031 [P] [US4] Implement pure summary calculation module computing `ActivitySummary.totalCount`, `ActivitySummary.last7DaysCount`, `ActivitySummary.last14DaysCount`, `ActivitySummary.daysSinceLastActivity`, and `ActivitySummary.countsByCategory` per `specs/001-ei-job-search-log/data-model.md` in `src/domain/summary.ts`
- [X] T032 [P] [US4] Implement `SummaryBar` component displaying live 7-day, 14-day, total, days-since-last, category breakdown chips, and non-blocking backup status action in `src/components/SummaryBar.tsx`
- [X] T033 [P] [US4] Implement `GuidanceDrawer` component documenting Service Canada's 8 qualifying activity categories, expected log details, 6-year retention guidance, MSCA upload constraints (<5 MB, unencrypted, no employer signatures), and prominent non-affiliation/non-legal-advice disclaimer in `src/components/GuidanceDrawer.tsx`
- [X] T034 [US4] Integrate `SummaryBar` and `GuidanceDrawer` into `src/App.tsx` and refine responsive mobile layout (360px+ viewports without horizontal form overflow) across `src/components/Layout.tsx`, `src/components/EntryForm.tsx`, and `src/index.css` (depends on T031, T032, T033)
- [X] T035 [P] [US4] Write unit tests for `ActivitySummary` calculations (7-day and 14-day inclusive windows, empty log, boundary calendar dates) in `tests/unit/summary.test.ts`
- [X] T036 [US4] Write Playwright E2E test for US4 verifying live summary updates, EI Record-Keeping Guide content/disclaimers, 360px mobile viewport ergonomics (zero horizontal form overflow), and offline logging/export operation in `tests/e2e/us4-summary-guidance-offline.spec.ts`

**Checkpoint**: All four user stories are complete and independently verified.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Constitution Principle VI documentation, security/offline hardening verification, and full end-to-end validation against `quickstart.md`.

- [X] T037 [P] Create Architecture Decision Records documenting local-first v1 + dual-mode v2 portability and client-side PDF/privacy guardrails in `docs/adr/0001-local-first-v1-and-dual-mode-portability.md` and `docs/adr/0002-client-side-pdf-and-privacy-guardrails.md`
- [X] T038 [P] Update root `README.md` with project overview, privacy guarantees (zero server PII, permanent SIN prohibition), local setup/test commands, backup schema link, and phased v1/v2 roadmap per Constitution Principle VI
- [X] T039 Harden and verify production build security and offline PWA precaching (`connect-src 'none'` CSP, zero external font/telemetry assets, `npm audit --audit-level=moderate`) in `vite.config.ts` and `index.html`
- [X] T040 Run full verification pipeline (`npm run typecheck`, `npm run test`, `npm run build`, `npm run test:e2e`) and validate all 5 scenarios in `specs/001-ei-job-search-log/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — starts immediately (`T001` first, then `T002`–`T005` in parallel).
- **Phase 2 (Foundational)**: Depends on Phase 1 completion — **BLOCKS** all user story phases (`T006` → `T008`/`T010`; `T007`, `T009`, `T011`, `T012`, `T013` parallelizable where file-independent).
- **Phase 3 (US1 - P1 MVP)**: Depends on Phase 2 completion. No dependency on US2–US4.
- **Phase 4 (US2 - P1 Audit Export)**: Depends on Phase 2 completion; integrates its modal button into `src/App.tsx` (after `T016` if sequential, while `T019`, `T020`, `T022`, `T023` can run in parallel with US1!).
- **Phase 5 (US3 - P2 Backup/Restore)**: Depends on Phase 2 completion; `T025`, `T026`, `T028`, `T029` are independent of US2 and wire into `src/App.tsx` in `T027`.
- **Phase 6 (US4 - P3 Summary & Guidance)**: Depends on Phase 2 completion; `T031`, `T032`, `T033`, `T035` are independent and wire into `src/App.tsx` in `T034`.
- **Phase 7 (Polish)**: Depends on completion of US1–US4 (`T037` and `T038` can run in parallel before final `T039`–`T040` gate check).

### Parallel Execution Examples

```bash
# Phase 2 parallel foundation wave (after T006):
Task: "T007 [P] Service Canada allow-list constants in src/domain/constants.ts"
Task: "T009 [P] EntryStore port interface in src/storage/entryStore.ts"
Task: "T012 [P] ConfirmDialog & Layout in src/components/ConfirmDialog.tsx and src/components/Layout.tsx"

# Phase 3 (US1) parallel UI components:
Task: "T014 [P] [US1] EntryForm in src/components/EntryForm.tsx"
Task: "T015 [P] [US1] EntryList in src/components/EntryList.tsx"

# Phase 4 (US2) parallel exporters & tests:
Task: "T019 [P] [US2] CSV exporter in src/export/auditCsv.ts"
Task: "T020 [P] [US2] Audit PDF builder in src/export/auditPdf.ts"
Task: "T022 [P] [US2] CSV unit tests in tests/unit/auditCsv.test.ts"
Task: "T023 [P] [US2] PDF integration & 500-entry benchmark tests in tests/integration/auditExport.test.ts"

# Phase 6 (US4) parallel summary & guide modules:
Task: "T031 [P] [US4] Summary calculator in src/domain/summary.ts"
Task: "T032 [P] [US4] SummaryBar in src/components/SummaryBar.tsx"
Task: "T033 [P] [US4] GuidanceDrawer in src/components/GuidanceDrawer.tsx"
```

---

## Implementation Strategy

### MVP First (US1 + US2 Core Loop)

1. Complete **Phase 1: Setup** (`T001`–`T005`) and **Phase 2: Foundational** (`T006`–`T013`).
2. Complete **Phase 3: User Story 1** (`T014`–`T018`) → **STOP and VALIDATE**: zero-account local logging, validation, SIN blocking, and reload persistence work end-to-end.
3. Complete **Phase 4: User Story 2** (`T019`–`T024`) → **STOP and VALIDATE**: claimants can now turn logged entries into an unencrypted <5 MB Service Canada Audit Template PDF and formula-safe CSV.

### Incremental Completion (6-Year Durability & Polish)

4. Complete **Phase 5: User Story 3** (`T025`–`T030`) → adds 6-year versioned portable backup/restore and Clear All Local Data.
5. Complete **Phase 6: User Story 4** (`T031`–`T036`) → adds live 7-day/14-day summaries, Service Canada EI guidance/disclaimers, and mobile/offline polish.
6. Complete **Phase 7: Polish** (`T037`–`T040`) → satisfies Constitution Principle VI (ADRs + README), security audit, and full `quickstart.md` validation.
