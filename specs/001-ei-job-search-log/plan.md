# Implementation Plan: Local-First Service Canada EI Job Search Log

**Branch**: `001-ei-job-search-log` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-ei-job-search-log/spec.md`

## Summary

Build LogHunt v1 as a free, open-source, English-only, local-first responsive web application enabling Service Canada Employment Insurance (EI) regular benefits claimants to log daily job search activities across all eight officially recognized "reasonable and customary efforts" categories, enforce strict allow-list validation and permanent SIN prohibition, generate unencrypted MSCA-ready (<5 MB) Service Canada Audit Template PDFs and formula-safe CSV exports, and protect 6-year record durability via a versioned portable backup schema (`1.0.0`) designed for future optional v2 microservice/RBAC backend migration.

## Technical Context

**Language/Version**: TypeScript 5.x (strict mode) on Node.js 22+ (verified on Node 25.8.1 / npm 11.11.0)

**Primary Dependencies**: React 19, Vite 6, Tailwind CSS v4, Zod (allow-list runtime validation), `jsPDF` + `jspdf-autotable` (client-side Audit Template PDF generation), `vite-plugin-pwa` (static offline asset precaching)

**Storage**: Client-side browser IndexedDB via a native typed `EntryStore` repository (`entries` + `workspace_meta` object stores) with graceful in-memory fallback (`MemoryEntryStore`) when storage is blocked or full; zero server-side storage in v1

**Testing**: Vitest + React Testing Library + `fake-indexeddb` (unit, validation/SIN security, backup contract, CSV neutralization, 500-entry PDF benchmark & integration tests); Playwright (desktop 1280px & mobile 360px E2E, reload persistence, zero-network assertion)

**Target Platform**: Modern evergreen desktop and mobile web browsers (360px+ viewports), statically hosted with offline capability after initial load

**Project Type**: Single-project static local-first web application (structured cleanly so optional v2 backend microservices can live alongside under `services/` later without breaking v1)

**Performance Goals**: Routine activity entry in <30s UX flow; Audit Template PDF and CSV export for up to 500 entries in <3 seconds on standard consumer devices; instant client-side filtering/search across 1,000+ entries

**Constraints**: Zero server-side PII transmission or third-party telemetry (`connect-src 'none'` in production CSP); zero SIN collection/storage with proactive 9-digit SIN detection; generated Audit Template PDFs unencrypted and <5 MB for MSCA upload; backup import hard cap of 5 MB / 10,000 entries with atomic fail-closed validation; offline-capable once loaded

**Scale/Scope**: Single-user local workspace (tens to ~1,000+ entries spanning multi-month claims and 6-year archived records), 4 prioritized user stories, English-only v1

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Evaluated against [LogHunt Constitution v1.1.0](../../.specify/memory/constitution.md):

| Principle / Constraint | Pre-Research Gate | Post-Design Re-Check | Verification Basis |
|------------------------|-------------------|----------------------|--------------------|
| **I. Security-First Architecture** | PASS | PASS | Deny-by-default production CSP (`connect-src 'none'`, `script-src 'self'`, `object-src 'none'`), minimal pinned dependencies audited with `npm audit`, fail-closed validation with non-leaking errors, XSS & CSV formula-injection defenses. |
| **II. User Privacy & Data Protection** | PASS | PASS | Local-first client mode stores all entries solely in browser IndexedDB on the user's device; zero server-side PII or third-party telemetry; permanent SIN prohibition enforced via UI omission + regex guardrail; full export and "Clear All Local Data" controls. |
| **III. Strict Input Validation** | PASS | PASS | Zod allow-list schemas validate all forms, export filters, and portable backup imports; `http`/`https`-only URLs; explicit field length limits and 5 MB / 10,000-entry import bounds; atomic rejection on malformed backups. |
| **IV. Microservice Architecture** | PASS (v1.1.0 scope) | PASS (v1.1.0 scope) | Constitution v1.1.0 explicitly permits standalone local-first client mode without backend microservices; `EntryStore` interface and versioned backup contract isolate storage for optional v2 microservices. |
| **V. Authentication & RBAC** | PASS (v1.1.0 scope) | PASS (v1.1.0 scope) | Constitution v1.1.0 scopes Auth/RBAC to backend services and remote endpoints; zero-account local-first v1 exposes no remote endpoints. |
| **VI. Comprehensive Documentation** | PASS | PASS | Machine-readable backup schema ([contracts/portable-backup.schema.json](./contracts/portable-backup.schema.json)), export & persistence contracts ([contracts/audit-export-contract.md](./contracts/audit-export-contract.md)), [data-model.md](./data-model.md), [research.md](./research.md), [quickstart.md](./quickstart.md), plus root README and ADRs updated alongside code. |
| **Dual-Mode Portability** | PASS | PASS | Portable backup uses semantic `schemaVersion: "1.0.0"`, UUID v4 entry IDs, and ISO 8601 timestamps so v1 local users can archive for 6 years and migrate cleanly to optional v2 backend services. |

**Gate Result**: PASS (pre-research and post-design). Zero unjustified violations.

## Project Structure

### Documentation (this feature)

```text
specs/001-ei-job-search-log/
├── plan.md                                  # This file (/speckit-plan output)
├── research.md                              # Phase 0 technical decisions & rationale
├── data-model.md                            # Phase 1 entities, enums, validation & state transitions
├── quickstart.md                            # Phase 1 runnable end-to-end validation guide
├── checklists/
│   └── requirements.md                      # Specification quality checklist
├── contracts/
│   ├── portable-backup.schema.json          # JSON Schema Draft 2020-12 for v1.0.0 portable backup
│   └── audit-export-contract.md             # Audit PDF template, CSV escaping & EntryStore contracts
└── tasks.md                                 # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code (repository root)

```text
src/
├── domain/
│   ├── types.ts             # Core domain types (JobSearchEntry, WorkspaceMeta, ActivitySummary)
│   ├── constants.ts         # Service Canada allow-listed categories, methods, outcomes & limits
│   ├── validation.ts        # Zod allow-list schemas, SIN pattern detector, safe URL check
│   └── summary.ts           # Pure 7-day, 14-day, category breakdown & days-since-last calculators
├── storage/
│   ├── entryStore.ts        # EntryStore port interface & storage mode/import result types
│   ├── indexedDbStore.ts    # Native IndexedDB implementation (entries + workspace_meta stores)
│   └── memoryStore.ts       # Graceful in-memory fallback when IndexedDB is unavailable/full
├── export/
│   ├── auditPdf.ts          # Service Canada Job Search Record PDF builder (jsPDF + autotable)
│   ├── auditCsv.ts          # RFC 4180 CSV serializer with OWASP formula-injection neutralization
│   └── portableBackup.ts    # Versioned 1.0.0 JSON backup serializer & strict atomic importer
├── components/
│   ├── Layout.tsx           # App shell, privacy badge, offline/storage banners, navigation
│   ├── SummaryBar.tsx       # Activity summary metrics & non-blocking backup status reminder
│   ├── EntryForm.tsx        # Add/edit activity form with category-aware labels & SIN warning
│   ├── EntryList.tsx        # Chronological entries, search, category/outcome/date-range filters
│   ├── AuditExportModal.tsx # Date-range filter, optional header name, PDF/CSV export + size check
│   ├── BackupPanel.tsx      # Download backup, validated import preview (merge/replace), clear data
│   ├── GuidanceDrawer.tsx   # Service Canada qualifying activities guide, 6-year rule & disclaimers
│   └── ConfirmDialog.tsx    # Explicit confirmation dialog for delete, replace, and clear-all
├── App.tsx
├── main.tsx
└── index.css

public/
├── manifest.webmanifest     # PWA metadata for offline-capable web app
└── icons/

tests/
├── unit/                    # Domain validation, SIN detector, CSV escaping, summary math
├── contract/                # Portable backup JSON Schema v1.0.0 & round-trip contract tests
├── integration/             # IndexedDB store, merge/replace import, 500-entry PDF (<5 MB, <3s), UI
└── e2e/                     # Playwright desktop (1280px) & mobile (360px) journeys + zero-network check

docs/
└── adr/                     # Architecture Decision Records (Constitution Principle VI)
```

**Structure Decision**: Single-project static TypeScript/React web application at repository root with strict separation between `src/domain/` (pure validation and business logic), `src/storage/` (swappable `EntryStore` persistence port), `src/export/` (PDF/CSV/backup generators), and `src/components/` (responsive UI). This keeps v1 minimal and easy to audit while allowing an optional v2 microservice backend to be introduced cleanly later without disturbing v1 client modules or the shared `portable-backup.schema.json` contract.

## Complexity Tracking

No Constitution Check violations. All six Core Principles and Security & Architectural Constraints of LogHunt Constitution v1.1.0 are satisfied without exceptions.
