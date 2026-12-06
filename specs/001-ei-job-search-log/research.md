# Technical Research: Local-First Service Canada EI Job Search Log

**Feature**: `001-ei-job-search-log` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

All technical unknowns for LogHunt v1 have been resolved below using the Decision / Rationale / Alternatives format, aligned with [LogHunt Constitution v1.1.0](../../.specify/memory/constitution.md).

## 1. Frontend Framework & Build Toolchain

- **Decision**: **React 19 + TypeScript 5 + Vite 6 + Tailwind CSS v4** (pure static client-side web application).
- **Rationale**: Delivers a fast, responsive UI across 360px+ mobile and desktop screens with strict static typing, minimal runtime dependencies, zero server runtime cost (matching the free/open-source public utility model), and zero-overhead static deployment. React + TypeScript also maximizes open-source contributor accessibility and aligns cleanly with a potential React Native v2 mobile app.
- **Alternatives considered**:
  - *Next.js / Remix*: Adds SSR/server infrastructure unnecessary for a zero-backend local-first v1 app.
  - *Vanilla HTML/JS*: Higher bug risk for complex validated forms, conditional category fields, accessible confirmation dialogs, and automated UI testing.
  - *Heavy UI component libraries (MUI, Ant Design)*: Rejected to keep dependencies minimal and audited per Constitution Principle I.

## 2. Client-Side Local Persistence

- **Decision**: **Native browser IndexedDB** accessed via a small, strictly typed repository module (`IndexedDbEntryStore`) implementing an `EntryStore` interface, paired with an automatic **in-memory fallback (`MemoryEntryStore`)** and warning banner when IndexedDB is unavailable or quota-exceeded.
- **Rationale**: IndexedDB avoids `localStorage`'s ~5 MB synchronous string ceiling, handles 1,000+ entries without blocking the main thread, supports atomic transactional writes for backup replace/merge operations, and introduces zero external database wrapper dependencies. Keeping persistence behind an `EntryStore` interface enables adding an optional v2 cloud-sync adapter without rewriting UI or domain code.
- **Alternatives considered**:
  - *`localStorage`*: Synchronous main-thread serialization, tight ~5 MB quota, weaker transactional guarantees for atomic restore.
  - *SQLite WASM / PGlite*: Adds multi-megabyte WASM payloads disproportionate to a single-user activity log.
  - *Dexie.js*: Useful abstraction, but unnecessary third-party dependency for two small object stores (`entries` and `workspace_meta`).

## 3. Input Validation, Backup Schema Validation & SIN Guardrail

- **Decision**: **Zod** (single, zero-dependency, CSP-safe runtime validation library) for all form, export-filter, and backup-import boundaries, paired with a dedicated **Canadian SIN pattern detector** (`(?<!\d)\d{3}(?:[\s-]\d{3}[\s-]\d{3}|\d{6})(?!\d)`).
- **Rationale**: Enforces Constitution Principle III (allow-list validation, bounded lengths, safe `http`/`https`-only URLs, fail-closed errors) at every boundary without requiring `unsafe-eval` under strict Content Security Policy. Using digit-boundary checks in the SIN detector reliably catches `123-456-789`, `123 456 789`, and `123456789` while avoiding false positives on 10-digit North American phone numbers (`416-555-0199`, `4165550199`).
- **Alternatives considered**:
  - *Ajv*: Requires code generation (`unsafe-eval`) unless precompiled, conflicting with strict CSP.
  - *Ad-hoc hand-written checks*: Higher risk of validation drift across forms and nested backup import payloads.

## 4. Audit-Ready Service Canada Template PDF Generation

- **Decision**: **`jsPDF` + `jspdf-autotable`** generating an unencrypted, US Letter (8.5" × 11") PDF client-side using standard PDF core fonts (Helvetica).
- **Rationale**: `jspdf-autotable` provides deterministic multi-page table pagination, automatic cell text wrapping, repeated column headers across pages, and "Page X of Y" footers. Using core PDF fonts eliminates embedded font bloat—keeping a 500-entry export well under ~300 KB (far below MSCA's 5 MB ceiling) and completing in under 1 second on consumer devices. Generating a `Blob` client-side allows exact byte-size verification before download (FR-013) and automated testing in Vitest without a browser print dialog.
- **Alternatives considered**:
  - *`pdf-lib`*: No built-in table layout or line-wrapping engine; custom multi-page pagination would be brittle.
  - *`pdfmake`*: Larger bundle footprint due to embedded VFS fonts.
  - *Browser `window.print()`*: Cannot verify generated PDF file size against MSCA's 5 MB limit, cannot guarantee consistent headers/footers across browsers, and cannot be deterministically unit-tested.

## 5. CSV Export & Formula-Injection Neutralization

- **Decision**: Dedicated zero-dependency **RFC 4180 CSV serializer** implementing OWASP CSV/Formula Injection neutralization (prefixing any cell beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` with a leading single quote `'` before standard double-quote escaping).
- **Rationale**: Satisfies FR-010 and FR-014 cleanly with zero extra dependencies and complete unit-test coverage against malicious/accidental formula strings.
- **Alternatives considered**:
  - *PapaParse / json2csv*: Unnecessary external dependency for one-way CSV serialization of flat tabular rows.

## 6. Offline Capability & Zero-Network Privacy Enforcement

- **Decision**:
  - **Strict production Content Security Policy (CSP)** including `connect-src 'none'`, `script-src 'self'`, `object-src 'none'`, and `frame-ancestors 'none'`, enforcing zero network exfiltration at the browser level (SC-006).
  - **Static asset precaching via `vite-plugin-pwa`** (Workbox precaching of local build artifacts only; zero external font/CDN fetches) plus `manifest.webmanifest` so the loaded web app works reliably offline (FR-021).
- **Rationale**: Guarantees zero external calls or third-party telemetry (Constitution Principle II) while supporting intermittent or offline job-search logging and local PDF/CSV/backup exports.
- **Alternatives considered**:
  - *Online-only static site*: Fails FR-021 when a claimant opens or reloads the app with spotty mobile connectivity.
  - *Custom hand-written Service Worker*: Higher risk of stale-cache update bugs compared to Workbox's generated precache manifest.

## 7. Versioned Portable Backup Contract (Dual-Mode v1 → v2 Bridge)

- **Decision**: **Schema-versioned UTF-8 JSON backup file** (`schemaVersion: "1.0.0"`, `app: "loghunt"`, `exportedAt`, `entries: [...]`) formally documented via JSON Schema Draft 2020-12 in `contracts/portable-backup.schema.json`, using UUID v4 (`crypto.randomUUID()`) stable entry identifiers and `YYYY-MM-DD` calendar dates.
- **Rationale**: Directly fulfills Constitution Dual-Mode Portability and Principle VI (machine-readable contracts), ensures idempotent merge deduplication by `id`, enforces a 5 MB upload ceiling before parsing, and gives optional v2 backend microservices a stable, versioned import/export contract.
- **Alternatives considered**:
  - *CSV-only backup*: Loses strict schema versioning, stable UUIDs, and creation/update timestamps needed for idempotent merge and v2 sync.

## 8. Testing & Quality Verification Stack

- **Decision**: **Vitest + React Testing Library + `fake-indexeddb`** for unit, validation/security, contract, and component integration tests; **Playwright** for desktop (`1280×800`) and mobile (`360×800`) end-to-end verification (including zero-network assertion, reload persistence, and real file downloads).
- **Rationale**: Satisfies Constitution Development Workflow & Quality Gate 3 (automated input validation, boundary, injection, and security tests) and Gate 4 (contract verification) with fast local execution on Node 25+.
- **Alternatives considered**:
  - *Jest*: Slower ESM/Vite setup compared to native Vitest integration.
  - *Cypress*: Heavier runtime and slower mobile/network-interception assertions than Playwright.
