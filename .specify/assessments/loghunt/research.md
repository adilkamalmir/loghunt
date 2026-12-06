# Idea Research: Service Canada EI Job Search Log App

- **Slug**: loghunt
- **Created**: 2026-12-06
- **Evidence confidence (overall)**: medium

## Users & Demand

- **Large recurring claimant pool in Canada**: Statistics Canada reports between ~462,300 and ~569,000 regular EI beneficiaries per month across 2024–2026 (e.g., 547,760 in May 2026; 538,910 in September 2026), representing a sizable ongoing population subject to job-search rules — [source: statcan.gc.ca Tables 14-10-0011-01 & 14-10-0454-01, via search summary] (confidence: high)
- **High annual inflow of new claims**: ESDC / Canada Employment Insurance Commission *EI Monitoring and Assessment Reports* track roughly ~1.3 million new regular EI claims established per year in baseline periods (fluctuating with economic conditions) — [source: canada.ca, via search summary] (confidence: medium)
- **Recurring claimant confusion and audit anxiety**: Canadian community threads (`r/PersonalFinanceCanada`, `r/EICERB`) repeatedly surface confusion over what qualifies as an acceptable EI job search log, how many applications per week are expected (Service Canada sets no fixed public quota), and stress over reconstructing past job searches if audited — [source: reddit.com, via search summary] (confidence: medium)
- **High financial stakes when audited without records**: Claimants who cannot prove "reasonable and customary efforts" risk retroactive ineligibility, repayment of received EI benefits plus interest, financial penalties, and impacts on future claims — [source: canada.ca; reddit.com, via search summary] (confidence: medium)
- **Stated vs. observed behavior gap**: While claimants frequently ask for advice on keeping logs, observed coping behavior overwhelmingly favors free spreadsheets (Excel/Google Sheets), paper notebooks, or saved confirmation emails rather than dedicated apps; many claimants report completing entire claims without ever being audited — [source: reddit.com, via search summary] (confidence: medium)
- **No direct user validation yet**: No primary interviews, landing-page smoke tests, or willingness-to-pay measurements have been conducted with EI claimants to confirm demand for a dedicated app over a spreadsheet — [ASSUMPTION] (confidence: low)

## Prior Art

- **Internal repository**: Greenfield repository containing only a two-line `README.md` and `.specify/assessments/loghunt/intake.md`; no existing specs, code, or prior internal attempts — [source: local repository inspection] (confidence: high)
- **Government of Canada / Service Canada tools**: Service Canada does not offer a dedicated standalone EI job search logging app. Its official *Job Bank* app (iOS/Android/web) tracks only Job Bank searches/applications, and *My Service Canada Account (MSCA)* handles bi-weekly declarations and document uploads rather than daily logging — [source: canada.ca; jobbank.gc.ca, via search summary] (confidence: high)
- **Commercial job application trackers (Huntr, Teal)**: Mature web apps with browser extensions that capture job postings and export CSVs. Huntr's free tier caps at 100 jobs; Teal offers unlimited free spreadsheet-style tracking. Both focus on job-application pipelines rather than Service Canada's broader qualifying activities or 6-year audit readiness — [source: offboard.co, via search summary] (confidence: medium)
- **General-purpose productivity tools (Excel, Google Sheets, Notion, Trello, Airtable)**: Frequently recommended across Canadian job-seeker forums and blogs as zero-cost, easily printable logs that claimants fully own — [source: reddit.com; hijobseeker.ca, via search summary] (confidence: medium)
- **Open-source job trackers on GitHub**: Projects such as `lbwalton/ai-job-tracker` (self-hosted web/PWA with browser extension and timeline) and `Gsync/jobsync` (privacy-focused application tracker), along with community "Job Search Canada" spreadsheet templates, demonstrate low technical barriers but limited mainstream adoption for EI compliance specifically — [source: github.com; reddit.com, via search summary] (confidence: medium)
- **Job board native histories (Indeed, LinkedIn)**: Automatically log applications submitted within each platform, but fragment records across sites and omit offline or non-application job search activities — [source: canada-talents.ca, via search summary] (confidence: medium)
- **US state unemployment portals (e.g., New York JobZone)**: Some US jurisdictions embed work-search logs directly in state portals, illustrating government-native precedent elsewhere that Service Canada has not replicated in MSCA — [source: unemploymentassistancegroup.com, via search summary] (confidence: medium)

## Market & Context

- **Status quo alternatives**: Today, claimants rely on spreadsheets, paper notebooks, email folders/screenshots of confirmations, or free job trackers (Teal/Huntr) — [source: reddit.com; offboard.co, via search summary] (confidence: high)
- **Cost of doing nothing**: For claimants who are never audited, the cost of informal or ad-hoc tracking is near zero; for those selected for an audit or integrity review, the cost is high (hours reconstructing old emails/applications, or potential benefit clawbacks and penalties) — [source: reddit.com; canada.ca, via search summary] (confidence: medium)
- **Broad definition of qualifying EI activities**: Service Canada's "reasonable and customary efforts" explicitly include non-application activities: assessing opportunities, preparing resumes/cover letters, registering on job banks/employment agencies, attending workshops/job fairs, networking, contacting employers, applying, attending interviews, and competency evaluations — [source: canada.ca, via search summary] (confidence: high)
- **Audit submission mechanics favor static exports over live links**: Service Canada accepts supporting audit documents primarily as uploaded PDFs or images (JPEG/PNG) via MSCA, or physical copies by mail / in-person drop-off. Employers are not required to sign forms — [source: canada.ca; unemploymentcanada.ca, via search summary] (confidence: medium)

## Data & Constraints

- **6-year record retention requirement**: Service Canada instructs EI claimants to retain their job search record for **6 years** in case of retroactive verification or audit, aligning with federal statutory review periods under the *Employment Insurance Act* — [source: canada.ca; justice.gc.ca, via search summary] (confidence: high)
- **Expected log fields**: Service Canada guidance expects date of contact/activity, employer or organization name, contact person/info (or job board/website), method of contact/activity type, position/type of work sought, and outcome — [source: canada.ca, via search summary] (confidence: high)
- **MSCA file upload constraints**: Documents uploaded through MSCA typically must be under 5 MB per file, in standard formats (PDF/JPEG/PNG), and **not** password-protected or encrypted — [source: unemploymentcanada.ca, via search summary] (confidence: medium)
- **Canadian privacy compliance (PIPEDA & Quebec Law 25)**: Storing personal job-search and EI-related records triggers federal PIPEDA and—if any Quebec resident uses the app—Quebec's Law 25 regardless of where servers are hosted. Law 25 mandates explicit granular consent, a designated Privacy Officer, privacy-by-default settings, deletion and data-portability rights, breach reporting, and a Privacy Impact Assessment (PIA) before storing/transferring data outside Quebec — [source: upperharbour.ca; transpark.tech; mapledeploy.ca; cfib-fcei.ca, via search summary] (confidence: high)
- **High-sensitivity PII boundary (SIN)**: Mailed Service Canada submissions ask claimants to write their Social Insurance Number (SIN) on submitted pages; collecting or storing SINs inside a third-party app would create disproportionate security and liability risk — [ASSUMPTION] (confidence: medium)
- **Bilingual market expectations**: Canada is officially bilingual (English/French) and Quebec represents a major share of EI claimants; French-language UX and export support may be expected for national reach — [ASSUMPTION] (confidence: medium)
- **Multi-platform maintenance overhead**: Delivering and maintaining both a web app and native mobile apps (iOS/Android) increases engineering, App Store compliance, and ongoing support cost compared to a mobile-responsive web app — [ASSUMPTION] (confidence: high)

## Evidence Against the Idea

- **Free, entrenched, zero-lock-in substitutes**: Spreadsheets (Google Sheets/Excel), notebooks, and unlimited free job trackers (Teal) already satisfy Service Canada's tabular record expectations with zero subscription cost and full user ownership — [source: reddit.com; offboard.co, via search summary] (confidence: high)
- **Structural churn and weak willingness to pay**: Regular EI claims are temporary by design (weeks to months); users stop needing daily logging once re-employed, and while on EI they are experiencing reduced income, creating a difficult consumer SaaS monetization and retention profile — [ASSUMPTION] (confidence: high)
- **Low perceived audit frequency weakens habit formation**: Community reports suggest many claimants never get audited, reducing the felt urgency to adopt and maintain a dedicated daily logging tool — [source: reddit.com, via search summary] (confidence: medium)
- **6-year retention vs. app longevity mismatch**: Because audits can occur up to 6 years after a claim, relying on a small third-party hosted app risks data loss if the service shuts down or changes pricing—whereas a local spreadsheet or PDF stays under the user's control — [ASSUMPTION] (confidence: high)
- **Manual entry friction**: Job seekers already submit applications across fragmented platforms (Indeed, LinkedIn, Job Bank, company ATS portals); manually re-entering every activity into a separate EI-specific log risks rapid drop-off — [ASSUMPTION] (confidence: medium)
- **Platform / government displacement risk**: Service Canada or Job Bank could introduce a built-in EI job search log export inside MSCA or Job Bank, reducing the need for a standalone tool — [ASSUMPTION] (confidence: low)
- **Web + mobile scope risk**: Building separate web and native mobile apps for a narrow compliance logging workflow may be over-scoped relative to user need if a responsive web experience suffices — [ASSUMPTION] (confidence: medium)

## Gaps & Open Questions

- [NEEDS CLARIFICATION: What is the actual annual rate of Service Canada EI job-search-log audits or integrity interviews among regular beneficiaries?]
- [NEEDS CLARIFICATION: What is the intended operating/business model for loghunt (free/open-source public utility, one-time payment, freemium SaaS, or personal/portfolio build)?]
- [NEEDS CLARIFICATION: Have current or recent EI claimants been interviewed to verify why spreadsheets or existing trackers (e.g., Teal, Huntr) fall short for them?]
- [NEEDS CLARIFICATION: Does Service Canada send a specific standardized job-search form code/layout during audits whose structure an exported PDF should match?]
- [NEEDS CLARIFICATION: Are French-language UI/exports and Quebec Law 25 compliance in scope from day one, or deferred?]
- [NEEDS CLARIFICATION: What does "shared if there is an audit" require in practice—primarily MSCA-ready PDF/CSV downloads, or also a shareable link?]

## Sources

- `https://www.canada.ca` — Service Canada EI regular benefits, reasonable and customary efforts, 6-year job search record keeping, MSCA document upload, EI Monitoring and Assessment Reports (host: `canada.ca`, policy: search-summary; direct fetch skipped: host not on allowlist)
- `https://www150.statcan.gc.ca` — Statistics Canada Tables 14-10-0011-01 & 14-10-0454-01, monthly regular EI beneficiaries 2024–2026 (host: `statcan.gc.ca`, policy: search-summary; direct fetch skipped: host not on allowlist)
- `https://www.jobbank.gc.ca` — Government of Canada Job Bank web and mobile app overview (host: `jobbank.gc.ca`, policy: search-summary; direct fetch skipped: host not on allowlist)
- `https://laws-lois.justice.gc.ca` — Federal statutory record-keeping periods under the Employment Insurance Act (host: `justice.gc.ca`, policy: search-summary; direct fetch skipped: host not on allowlist)
- `https://www.reddit.com` — Community discussions on `r/PersonalFinanceCanada` and `r/EICERB` regarding EI job search logs and audits (host: `reddit.com`, policy: search-summary; direct fetch skipped: host not on allowlist)
- `https://github.com` — Open-source job tracker repositories (`lbwalton/ai-job-tracker`, `Gsync/jobsync`) (host: `github.com`, policy: allowlisted; consulted via search-summary)
- `https://offboard.co` — Comparison of Huntr and Teal free-tier limits and export capabilities (host: `offboard.co`, policy: search-summary; direct fetch skipped: host not on allowlist)
- `https://unemploymentcanada.ca` — MSCA document upload formatting constraints (PDF/image, ~5 MB limit, unencrypted) (host: `unemploymentcanada.ca`, policy: search-summary; direct fetch skipped: host not on allowlist)
- `https://unemploymentassistancegroup.com` — Overview of US state unemployment work-search log portals such as NY JobZone (host: `unemploymentassistancegroup.com`, policy: search-summary; direct fetch skipped: host not on allowlist)
- `https://hijobseeker.ca` — Job seeker tracking tools such as Trello/Notion/Airtable (host: `hijobseeker.ca`, policy: search-summary; direct fetch skipped: host not on allowlist)
- `https://canada-talents.ca` — Canadian job board apps (Job Bank, Indeed, LinkedIn) (host: `canada-talents.ca`, policy: search-summary; direct fetch skipped: host not on allowlist)
- `https://upperharbour.ca`, `https://transpark.tech`, `https://mapledeploy.ca`, `https://www.cfib-fcei.ca` — PIPEDA and Quebec Law 25 obligations, Section 17 PIA for data outside Quebec, consent, data portability, and breach notification (hosts: `upperharbour.ca`, `transpark.tech`, `mapledeploy.ca`, `cfib-fcei.ca`, policy: search-summary; direct fetch skipped: hosts not on allowlist)
