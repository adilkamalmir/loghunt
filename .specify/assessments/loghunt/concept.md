# Concept: Service Canada EI Job Search Audit Log

- **Slug**: loghunt
- **Created**: 2026-12-06
- **Updated**: 2026-12-06
- **Recommended option**: Option B (Phased) — Local-First EI Audit Log Web App (v1) + Optional Microservice/RBAC Sync Backend & Mobile (v2)

## Options

### Option A — Do Nothing / Curated EI Compliance Spreadsheet Template
- **Sketch**: Skip building a custom application and instead publish a free, pre-formatted spreadsheet template tailored to Service Canada EI rules. The template provides the exact columns Service Canada expects, a structured list of qualifying non-application job search activities, a print-to-PDF layout sized for My Service Canada Account (MSCA) upload, and a brief 6-year record-retention checklist. Claimants copy it into their own spreadsheet tool and keep full ownership of their file.
- **Appetite**: small (days)
- **Trade-offs**: Wins on near-zero build and maintenance cost, zero server-side privacy liability, and 100% user ownership for 6+ years. Sacrifices mobile-friendly daily capture ergonomics, guided EI compliance prompts, automatic audit-template filling, and meaningful differentiation from existing free spreadsheets.
- **Rabbit holes**: Maintaining parallel template versions across Excel, Google Sheets, Apple Numbers, and Notion; adding brittle spreadsheet macros; or expanding into a full editorial/advice website.

### Option B (Phased) — Local-First EI Audit Log Web App (v1) + Optional Microservice/RBAC Sync Backend & Mobile (v2)
- **Sketch**: Deliver LogHunt as a free, open-source public utility in two clean phases bridged by one portable, versioned backup format:
  - **Phase 1 (v1 — Local-First Web App)**: A lightweight, English-only, mobile-friendly web app requiring no account or server storage. Claimants quickly log daily job search activities across all officially recognized Service Canada categories (applications, resume/cover-letter prep, job banks/agencies, workshops/job fairs, networking, interviews, competency evaluations) with clear guardrails never to enter a SIN. On demand—for bi-weekly reporting or an audit—LogHunt takes all logged entries (optionally filtered by claim date range) and populates a clean, Service Canada-oriented job search log template as an unencrypted, MSCA-ready PDF (under 5 MB) alongside CSV and portable backup exports for personal 6-year archiving.
  - **Phase 2 (v2 — Optional Backend & Mobile)**: An optional, self-hostable or hosted cloud-sync backend—built strictly under LogHunt Constitution Principles IV (Microservice Architecture) and V (Authentication & RBAC)—plus companion mobile apps and bilingual (English/French) + Quebec Law 25 compliance for users who opt into cross-device sync, while keeping local-first usage and offline 6-year exports permanently supported.
- **Appetite**: `small`–`medium` for v1 (1–3 weeks); `large` deferred for optional v2 (months)
- **Trade-offs**: Wins on immediate v1 speed, near-zero operating cost (fitting a free/open-source public utility), zero server-side PII exposure in v1 (deferring Quebec Law 25 cloud-hosting overhead until v2), 6-year durability via user-owned template exports and portable backups, and full alignment with LogHunt Constitution v1.1.0 across both phases. Sacrifices automatic cross-device sync, cloud recovery without manual backup, French UI, and native mobile apps during v1. Key risk: local-only users could lose records if they clear browser storage without downloading a backup, and real-world demand vs. free spreadsheets is still to be validated post-v1.
- **Rabbit holes**: Pulling v2 scope (user accounts, cloud sync, microservices, RBAC, French localization, Quebec Law 25 hosting, native mobile apps) into v1; building job-board scrapers or browser extensions; storing heavy proof attachments (screenshots/confirmation PDFs) that bloat local storage and exceed MSCA's ~5 MB PDF limit; or trying to pixel-match an unverified proprietary government form instead of a clean Service Canada-aligned template.

### Option C — Full Hosted Microservice Web App + Native Mobile Up Front (All-in-One v1)
- **Sketch**: Build the full account-based, microservice-backed web application with Authentication/RBAC, Canadian cloud hosting, PIPEDA and Quebec Law 25 compliance, bilingual UI, proof attachments, and native iOS/Android apps before launching to any users.
- **Appetite**: large (months)
- **Trade-offs**: Wins on day-one cross-device sync, cloud durability, and mobile polish. Heavily penalized by upfront engineering cost, ongoing hosting costs for a free open-source project with temporary-use churned claimants, immediate Quebec Law 25 PIA/compliance overhead, and high risk of over-building before validating claimant demand.
- **Rabbit holes**: Sustaining 6-year cloud storage costs for inactive free users; App Store review/maintenance overhead; Law 25 / Canadian data-residency compliance engineering before user validation; and email-parsing integrations.

## Recommendation

Recommend **Option B (Phased) — Local-First EI Audit Log Web App (v1) + Optional Microservice/RBAC Sync Backend & Mobile (v2)**.

This directly satisfies the user's goal of having **both** a local version and a full backend version while keeping v1 lean, free to operate, and aligned with LogHunt Constitution v1.1.0:
- **Matches the free/open-source public utility model**: v1 requires no backend hosting budget and no subscription monetization, while letting real EI claimants validate whether dedicated daily logging + automatic audit-template filling beats spreadsheets.
- **Delivers the core audit-template workflow immediately**: Turns daily logged activities into a clean, unencrypted, MSCA-ready Service Canada job search template PDF (under 5 MB) plus CSV and portable backup files without ever storing SINs.
- **Preserves the clean path to v2**: Designing around a versioned portable log format in v1 lets v2 introduce the constitution-governed microservice + Auth/RBAC backend, cross-device sync, bilingual/Law 25 support, and mobile apps without stranding local users or breaking 6-year offline ownership.

## Out of Scope (for v1)

- User accounts, authentication, RBAC, backend microservices, cloud storage of user PII, and automatic cross-device sync (deferred to optional v2).
- Native iOS and Android mobile apps (deferred to v2; v1 uses a mobile-friendly web experience).
- French-language UI/exports and Quebec Law 25 cloud-hosting infrastructure (deferred to v2; v1 is English-only with local-only device storage).
- Live shareable web links for Service Canada auditors (v1 produces static audit-template PDF/CSV exports for MSCA upload or printing/mailing).
- Uploading or storing heavy proof attachments (screenshots, confirmation PDFs, resumes) inside the log.
- Direct integration with My Service Canada Account (MSCA), Job Bank, Indeed, LinkedIn, or automated job-board scraping/browser extensions.
- Collecting or storing Social Insurance Numbers (SIN) or other sensitive government identifiers (permanent exclusion across all versions).
- Job discovery, resume building, career coaching, legal advice, or guaranteeing EI audit passage.

## Assumptions to Validate

- **Adoption vs. free spreadsheets**: Real EI claimants will find guided daily capture across Service Canada's qualifying activities plus one-click audit-template PDF generation compelling enough to use over raw spreadsheets or Teal (to be validated after shipping lean v1).
- **Local-only acceptability in v1**: Claimants are willing to keep records on one primary device with portable backup prompts in v1 before optional v2 cloud sync exists.
- **Audit template acceptance**: A clean, chronological Service Canada-aligned template PDF (covering date, employer/organization, contact info, activity type/method, position sought, outcome, and claim summary header; unencrypted and under 5 MB; with a blank handwritten/printable SIN field rather than stored SIN) satisfies Service Canada audit expectations in practice.
- **Demand for v2 cloud sync / mobile**: Sufficient v1 usage and user feedback will clarify whether investing in the optional v2 microservice/RBAC backend and mobile app is warranted.
