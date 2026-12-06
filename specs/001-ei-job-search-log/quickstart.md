# Quickstart & Validation Guide: Local-First Service Canada EI Job Search Log

**Feature**: `001-ei-job-search-log` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

This guide defines how to run LogHunt locally and validate every acceptance scenario, constitution gate, and success criterion end-to-end once implementation is complete.

## Prerequisites

- Node.js 22+ (verified locally with Node 25.8.1) and npm 10+
- Modern evergreen web browser (Chromium, Firefox, or Safari)

## Local Setup & Commands

```bash
# Install dependencies (pinned via package-lock.json)
npm ci

# Start local development server
npm run dev

# Build static production bundle (with offline precaching)
npm run build
npm run preview

# Security & quality checks
npm audit --audit-level=moderate
npm run typecheck
npm run test          # Vitest unit, contract, and integration tests
npm run test:e2e      # Playwright desktop (1280px) & mobile (360px) flows
```

## End-to-End Validation Scenarios

### Scenario 1 — Zero-Account Daily Logging & Persistence (US1, SC-001, SC-002)
1. Open the app in a fresh browser profile. Confirm zero login prompt and immediate access to the log entry form.
2. Add a **Job Application** entry with valid date, employer, position, method, URL (`https://...`), outcome, and notes. Verify entry appears immediately.
3. Add a **Preparing Resume / Cover Letter** entry without an employer name. Verify it saves cleanly under its qualifying category.
4. Reload the browser page. Confirm both entries persist locally.
5. Edit one entry and delete the other (verifying explicit confirmation dialog before deletion).
6. **Expected**: All operations persist cleanly across reloads; first-time log completes in <60s and routine log in <30s.

### Scenario 2 — Privacy, SIN Guardrail & Input Validation (FR-007 – FR-010, SC-006)
1. Open browser DevTools Network tab during normal usage (add, edit, filter, export PDF/CSV, export backup).
2. Attempt to enter `123-456-789` or `123456789` into Notes or Employer. Confirm immediate privacy warning blocks saving.
3. Enter a valid 10-digit phone number (`416-555-0199`) into Contact Info. Confirm it is NOT falsely blocked.
4. Attempt to save a future activity date or a `javascript:alert(1)` URL. Confirm validation rejects both with clear field messages and retains user input.
5. Enter `<script>alert(1)</script>` and `=CMD|' /C calc'!A0` into Notes and export CSV.
6. **Expected**: Zero outgoing network requests carrying user data or telemetry; script text renders harmlessly as plain text; CSV neutralizes formula cells with a leading `'`.

### Scenario 3 — Service Canada Audit Template PDF & CSV Export (US2, SC-003, SC-004)
1. Populate sample entries across multiple dates (and run the automated 500-entry benchmark test in `npm run test`).
2. Open **Audit Export**, select a date range subset, optionally enter a display name (never a SIN), and export PDF and CSV.
3. Open the downloaded PDF and verify against [contracts/audit-export-contract.md](./contracts/audit-export-contract.md):
   - Unencrypted (opens without password).
   - Chronological oldest-to-newest ordering with repeated table headers and `Page X of Y`.
   - Summary header matches filtered date range and counts; blank handwritten SIN box is present and unfilled.
   - File size reported in UI is under 5 MB (500-entry benchmark completes in <3s and stays <5 MB).

### Scenario 4 — Portable Backup, Restore & 6-Year Durability (US3, SC-005)
1. Verify backup reminder indicator shows unbacked-up changes. Click **Download Backup** and verify the downloaded file conforms to [contracts/portable-backup.schema.json](./contracts/portable-backup.schema.json).
2. Confirm backup indicator resets to up-to-date.
3. Open a fresh browser session (or click **Clear All Local Data** after confirming) and import the backup file.
4. Re-import the exact same backup file in **Merge** mode. Verify zero duplicate entries are created.
5. Upload a malformed or >5 MB file. Verify clean error rejection with existing entries completely untouched.

### Scenario 5 — Summary, EI Guide, Mobile Layout & Offline Mode (US4, SC-007, FR-021)
1. Verify 7-day, 14-day, total, days-since-last, and category counts update live as entries change.
2. Open the **EI Record-Keeping Guide** and verify Service Canada qualifying categories, 6-year retention note, MSCA upload constraints, and non-affiliation/non-legal-advice disclaimer.
3. Resize viewport to `360×800` (mobile). Confirm all forms, list items, and export controls are usable with zero horizontal form overflow.
4. Toggle DevTools **Offline** mode after loading the production preview build. Confirm adding entries, exporting PDF/CSV, and downloading backups still succeed offline.
