# ADR 0001: Local-First v1 & Dual-Mode Portability

- **Status**: Accepted
- **Date**: 2026-12-06
- **Constitution**: LogHunt Constitution v1.1.0 (Principles II, IV, V, VI, Dual-Mode Portability)

## Context

Service Canada Employment Insurance (EI) claimants must retain job search records for **6 years** for potential audits, while Canadian privacy laws (PIPEDA and Quebec Law 25) impose strict obligations on any centralized server storing claimant PII. LogHunt is built as a free, open-source public utility, so sustaining 6-year cloud hosting for temporary EI claims before validating user adoption carries high operational and compliance risk.

## Decision

1. **v1 operates in standalone local-first client mode** with zero user accounts, zero backend servers, and zero server-side PII storage.
2. **Persistence is abstracted behind `EntryStore`** (`src/storage/entryStore.ts`), implemented via native browser IndexedDB (`IndexedDbEntryStore`) with automatic fallback to `MemoryEntryStore` when browser storage is restricted.
3. **Dual-Mode Portability**: All backup exports and imports use a strict, schema-versioned JSON envelope (`schemaVersion: "1.0.0"`, `specs/001-ei-job-search-log/contracts/portable-backup.schema.json`) with UUID v4 entry identifiers and ISO 8601 timestamps.

## Consequences

- **Positive**: Zero hosting cost for user data in v1, zero server-side PIPEDA/Law 25 exposure, and guaranteed 6-year user ownership via portable backups and static PDF/CSV exports.
- **Positive**: An optional v2 microservice + Auth/RBAC backend (per Constitution Principles IV & V) can be added later by implementing a cloud-sync `EntryStore` adapter and consuming the exact `1.0.0` portable backup schema.
- **Trade-off**: v1 users must use portable backup export/import to move records between devices or protect against clearing browser storage.
