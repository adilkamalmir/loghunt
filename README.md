# LogHunt

A free, open-source, local-first web application for **Service Canada Employment Insurance (EI)** regular benefits claimants to log daily job search efforts and export audit-ready records.

> **Disclaimer**: LogHunt is an independent open-source utility and is **not affiliated with Service Canada** or the Government of Canada. It does not constitute legal advice or guarantee EI audit outcomes.

## Privacy & Security Guarantees (v1)

- **Local-First & Zero Server PII**: All job search entries stay exclusively on your device (in browser IndexedDB). No accounts, no backend servers, and zero analytics/telemetry.
- **Permanent SIN Prohibition**: LogHunt has no Social Insurance Number (SIN) field, never stores SINs, and actively blocks saving if a 9-digit SIN pattern is entered. Exported Audit PDFs include a blank handwritten SIN box for mailed submissions only.
- **MSCA-Ready Audit Exports**: Generates unencrypted, chronological US Letter PDFs (under Service Canada's 5 MB My Service Canada Account upload limit) and OWASP-neutralized CSV spreadsheets.
- **6-Year Portability**: Export and restore schema-versioned (`1.0.0`) JSON backups for 6-year offline archiving and future v2 cloud-sync migration.

## Local Development & Verification

Prerequisites: **Node.js 22+** and **npm 10+**.

```bash
# Install dependencies
npm ci

# Start development server
npm run dev

# Build static production bundle (with offline PWA precaching & production CSP)
npm run build
npm run preview

# Quality, security & test checks
npm run audit
npm run typecheck
npm run test
npm run test:e2e
```

## Architecture & Contracts

- **Data Model**: [specs/001-ei-job-search-log/data-model.md](specs/001-ei-job-search-log/data-model.md)
- **Portable Backup Schema (`1.0.0`)**: [specs/001-ei-job-search-log/contracts/portable-backup.schema.json](specs/001-ei-job-search-log/contracts/portable-backup.schema.json)
- **Export & Persistence Contracts**: [specs/001-ei-job-search-log/contracts/audit-export-contract.md](specs/001-ei-job-search-log/contracts/audit-export-contract.md)
- **Architecture Decision Records**: [docs/adr/](docs/adr/)

## Roadmap

- **v1 (Current)**: Local-first, English-only, responsive desktop & mobile web app with Service Canada Audit PDF/CSV export, 6-year portable JSON backups, and offline PWA support.
- **v2 (Planned / Optional)**: Microservice + Auth/RBAC cloud-sync backend (per [LogHunt Constitution v1.1.0](.specify/memory/constitution.md)), bilingual English/French support, Quebec Law 25 compliance, and companion mobile apps sharing the `1.0.0` portable backup contract.
