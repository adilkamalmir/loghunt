# Decision: Service Canada EI Job Search Audit Log

- **Slug**: loghunt
- **Decided**: 2026-12-06
- **Verdict**: go
- **Artifacts reviewed**: intake.md, research.md, problem.md, concept.md, `.specify/memory/constitution.md` (v1.1.0)

## Scorecard

| Criterion | Rating | Justification |
|-----------|--------|---------------|
| Problem validity | adequate | Real statutory obligation affecting ~462,300–569,000 monthly regular EI beneficiaries (~1.3M baseline annual claims) with a 6-year retention requirement and severe audit downside, though many claimants currently rely on ad-hoc spreadsheets. |
| Evidence strength | adequate | Service Canada rules, claimant volumes, MSCA file constraints, and PIPEDA/Quebec Law 25 obligations are well-cited (overall research confidence: medium); the creator explicitly accepts the lack of prior claimant interviews and chooses a lean v1 to validate directly with real users. |
| Value vs. inaction | adequate | As a free, open-source public utility with near-zero v1 operating cost, LogHunt lowers daily capture friction across Service Canada's non-application activities and auto-fills an MSCA-ready audit template from logged entries—beating ad-hoc spreadsheets on compliance clarity without locking users in. |
| Feasibility / appetite | strong | Phased Option B scopes v1 as a lean, English-only, local-first responsive web app (`small`–`medium` appetite, 1–3 weeks) while cleanly deferring the `large`-appetite microservice/RBAC backend and mobile app to optional v2. |
| Strategic fit | strong | Fully aligned with `.specify/memory/constitution.md` (v1.1.0): v1 honors Principles I, II, III, and VI under the ratified local-first client mode (zero server-side PII, no SIN storage), and v2's optional backend is explicitly bound to Principles IV (Microservice Architecture) and V (Auth & RBAC) via a shared portable backup contract. |
| Risk posture | adequate | Core risks are credibly mitigated for v1: local-only storage eliminates server-side PIPEDA/Law 25 hosting exposure and 6-year cloud-longevity risk; SINs are never collected or stored; static unencrypted <5 MB PDF/CSV template exports match MSCA rules. Residual risks (adoption vs. spreadsheets, browser data clearing without backup) are bounded by backup prompts and low v1 build cost. |

## Verdict & Rationale

Verdict: **go**. All blocking clarifications from the prior review have been resolved and `.specify/memory/constitution.md` has been amended to v1.1.0 to support dual-mode operation cleanly. Problem validity (`adequate`) and evidence strength (`adequate`) clear the bar, while scoping v1 as a free, open-source, English-only local-first web app with automatic Service Canada audit-template export raises Feasibility/appetite and Strategic fit to `strong` and Value vs. inaction and Risk posture to `adequate`. Shipping lean v1 now is the lowest-cost, lowest-risk way to validate real claimant demand before investing in the optional v2 microservice/RBAC backend and mobile app.

## If needs-clarification

Not applicable — verdict is `go`.

## If go — Handoff to `/speckit-specify`

- **Problem**: Regular Service Canada EI claimants must maintain a continuous, detailed record of job search efforts (including non-application activities) for up to 6 years for potential audits, yet Service Canada provides no dedicated logging tool—leaving claimants with fragmented tracking, uncertainty over required fields, and stressful retroactive reconstruction or clawback risk if audited.
- **Chosen approach**: **Option B (Phased) — v1 Local-First, Mobile-Friendly EI Audit Log Web App** (free, open-source public utility), designed around a versioned portable log backup format so an optional **v2 microservice + Auth/RBAC cloud-sync backend and mobile app** can be added later without breaking local-first ownership.
- **In scope (v1)**:
  - Responsive desktop + mobile web UI (English-only, zero-account, local-only device storage; zero server-side PII).
  - Fast daily logging covering all officially recognized Service Canada "reasonable and customary efforts" activity categories (applications, resume/cover-letter prep, job banks/agencies, workshops/job fairs, networking, interviews, competency evaluations) and expected fields (date, employer/organization, contact info/URL, activity type/method, position/work sought, outcome, notes).
  - Strict input validation and explicit guardrails preventing collection/storage of Social Insurance Numbers (SIN).
  - Automatic **Audit Template Export**: populate a clean, chronological Service Canada-oriented job search log template from logged entries (with optional claim date-range filtering) as an unencrypted, MSCA-ready PDF (<5 MB, with a blank handwritten/printable SIN line only on the exported document) plus CSV export.
  - Versioned portable backup export/import (for 6-year personal archiving, device transfer, and future v2 backend migration) plus gentle user prompts to back up local records.
  - Clear non-legal-advice disclaimer and 6-year retention guidance.
- **Out of scope (v1)**:
  - User accounts, authentication, RBAC, backend microservices, cloud storage/sync (deferred to optional v2).
  - Native iOS/Android mobile apps (deferred to v2).
  - French UI/exports and Quebec Law 25 cloud-hosting infrastructure (deferred to v2).
  - Live shareable audit links, heavy proof attachments (screenshots/PDF uploads), direct MSCA/Job Bank/Indeed/LinkedIn integrations or scrapers, SIN storage, job discovery, resume building, or legal advice.
- **Success metrics**:
  - Sustained weekly logging rate across active claim periods.
  - Median time to log a single activity vs. manual spreadsheet entry.
  - 100% of exported audit-template PDFs containing Service Canada's expected fields and staying unencrypted and under MSCA's 5 MB file limit without manual reformatting.
  - Reliable portable backup export/restore across sessions for 6-year user-owned durability.
  - Qualitative reduction in claimant audit anxiety and retention vs. raw spreadsheets/free trackers.
- **Carried-forward open questions**:
  - [NEEDS CLARIFICATION: Does Service Canada issue a specific standardized job-search form code/layout during audits, or is any clean tabular summary covering its published fields accepted in practice?]
  - [NEEDS CLARIFICATION: What is the actual annual rate of Service Canada EI job-search-log audits or integrity interviews among regular beneficiaries? (Informational context; non-blocking for v1.)]
