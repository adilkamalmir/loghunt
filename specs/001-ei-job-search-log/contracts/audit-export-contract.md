# Contracts: Audit Template Export & Local Persistence Interface

**Feature**: `001-ei-job-search-log` | **Date**: 2026-12-06 | **Spec**: [spec.md](../spec.md)

## 1. Service Canada Audit Template PDF Contract (FR-011 – FR-013)

- **Filename**: `ei-job-search-record-<startDate>-to-<endDate>.pdf` (using the covered entry date range or selected filter bounds).
- **Page Setup**: US Letter (`8.5in × 11in`, Landscape orientation recommended for legible 7-column Service Canada log tables — **Landscape US Letter** chosen so Date, Activity Category, Employer/Organization, Position, Method & Contact/Link, Outcome, and Notes print cleanly without cramped truncation).
- **Security / MSCA Compatibility**:
  - Must be **unencrypted** (no user/owner password, no `/Encrypt` dictionary in PDF trailer).
  - Core PDF font (`Helvetica`) only to minimize file size.
  - Byte-size check performed on generated `Blob`:
    - `< 4.5 MB`: Normal status ("MSCA-ready: X KB").
    - `4.5 MB – 5.0 MB`: Caution notice ("Approaching Service Canada's 5 MB upload limit").
    - `> 5.0 MB`: Explicit warning advising the user to split exports into narrower date ranges for MSCA upload.
- **Document Structure**:
  1. **Header Block**:
     - Title: `Employment Insurance (EI) Job Search Record`
     - Subtitle: `Record of Reasonable and Customary Efforts to Obtain Suitable Employment`
     - Metadata row: Claimant Name (only if provided at export time; otherwise blank line `________________________`), Covered Period (`YYYY-MM-DD to YYYY-MM-DD`), Generated Date (`YYYY-MM-DD`), Total Logged Activities (`N`).
     - Blank Handwritten SIN Box: `Social Insurance Number (SIN) — complete by hand ONLY if mailing to Service Canada: [   ] [   ] [   ] - [   ] [   ] [   ] - [   ] [   ] [   ]` (never pre-filled; never stored).
     - Compact Category Breakdown strip summarizing count per Service Canada qualifying category present in the export.
  2. **Chronological Activity Table** (sorted oldest-to-newest by `activityDate`, tie-broken by `createdAt`):
     - Columns: `Date` | `Activity Category` | `Employer / Organization` | `Position / Work Sought` | `Method & Contact / Link` | `Outcome` | `Notes`
     - Repeated header row on every page break.
     - Plain-text rendering of all user fields (no HTML/script interpretation).
  3. **Footer (Every Page)**:
     - Left: `Self-maintained record generated with LogHunt (independent open-source tool; not affiliated with Service Canada). Retain for 6 years.`
     - Right: `Page X of Y`

## 2. Audit CSV Export Contract (FR-010, FR-014)

- **Filename**: `ei-job-search-record-<startDate>-to-<endDate>.csv`
- **Encoding**: UTF-8, CRLF (`\r\n`) line endings per RFC 4180.
- **Ordering**: Chronological oldest-to-newest (matching PDF).
- **Exact Column Headers**:
  1. `Date`
  2. `Activity Category`
  3. `Employer / Organization`
  4. `Position / Work Sought`
  5. `Method`
  6. `Contact / Reference`
  7. `Job Posting URL`
  8. `Outcome`
  9. `Notes`
- **Formula-Injection Neutralization (OWASP)**:
  - Any cell value whose raw or leading-whitespace-trimmed text begins with `=`, `+`, `-`, `@`, `\t`, or `\r` MUST be prefixed with a leading single quote (`'`) before RFC 4180 quoting.
  - Any cell containing `,`, `"`, `\r`, or `\n` MUST be enclosed in double quotes with internal `"` doubled (`""`).

## 3. Client Persistence Port Contract (`EntryStore`)

Defines the internal storage boundary enabling zero-rewrite v2 backend sync integration:

```ts
export type StorageMode = 'indexeddb' | 'memory-fallback';

export interface ImportResult {
  mode: 'merge' | 'replace';
  addedCount: number;
  skippedDuplicateCount: number;
  totalCount: number;
}

export interface EntryStore {
  readonly mode: StorageMode;
  listEntries(): Promise<JobSearchEntry[]>;
  saveEntry(entry: JobSearchEntry): Promise<void>;
  deleteEntry(id: string): Promise<void>;
  importEntries(entries: JobSearchEntry[], mode: 'merge' | 'replace'): Promise<ImportResult>;
  clearAll(): Promise<void>;
  getWorkspaceMeta(): Promise<WorkspaceMeta>;
  markBackupCompleted(exportedAtIso: string): Promise<WorkspaceMeta>;
}
```
