# Problem Definition: Service Canada EI Job Search Compliance Record-Keeping

- **Slug**: loghunt
- **Created**: 2026-12-06
- **Updated**: 2026-12-06
- **Inputs used**: intake.md, research.md, user clarifications

## Problem Statement

People receiving Service Canada Employment Insurance (EI) regular benefits are legally required to maintain a continuous, detailed record of their job search efforts—including non-application activities—for up to 6 years in case of an audit, yet Service Canada provides no dedicated logging mechanism and claimants rely on fragmented or ad-hoc methods. As a result, claimants face recurring uncertainty over what counts as sufficient proof and risk tedious retroactive reconstruction or benefit clawbacks and penalties if audited.

## Affected Users & Stakeholders

- **Users**: Regular Service Canada EI claimants (~462,300–569,000 active monthly beneficiaries in Canada across 2024–2026; ~1.3M baseline new regular claims annually) — must continuously document "reasonable and customary efforts" across fragmented job boards and offline activities and retain records for 6 years.
- **Users**: Audited EI claimants (subset selected for Service Canada periodic reviews or integrity interviews) — must quickly produce and submit complete, legible proof meeting Service Canada's submission constraints under high financial stakes.
- **Stakeholders**: Project owner / creator — building LogHunt as a **free, open-source public utility** (low operating cost, no paid subscription), prioritizing a lean English-only local-first v1 to validate directly with real users, with an optional hosted/self-hostable backend and mobile app planned for a later phase.
- **Stakeholders**: Service Canada / ESDC integrity officers (indirect external stakeholder) — set compliance expectations and evaluate submitted records during audits, with no direct affiliation or endorsement.
- **Stakeholders**: Canadian privacy regulators (Office of the Privacy Commissioner under PIPEDA; Quebec CAI under Law 25 when hosted backend services store Quebec residents' PII) — govern legal obligations around handling personal job-search and EI-related data.

## Goals

- Enable EI claimants to reliably capture their daily job search efforts—covering both direct applications and Service Canada's broader qualifying activities—across fragmented job boards and offline channels.
- Give claimants clear confidence that their records cover Service Canada's expected audit fields without ever collecting or storing high-risk government identifiers (such as their SIN).
- Automatically populate a clean, Service Canada-oriented audit template from all logged entries so claimants can export an unencrypted, MSCA-compatible record (under ~5 MB) for online upload, printing/mailing, and personal 6-year archiving without vendor lock-in.
- Keep v1 operating cost and privacy exposure minimal via local-first operation while preserving a clean portable-data path toward an optional cloud-synced backend and mobile app in v2.
- Reduce the time, friction, and anxiety of preparing for a potential Service Canada audit compared to reconstructing history from emails, job boards, or ad-hoc notes.

## Non-Goals

- Replacing job boards (Job Bank, Indeed, LinkedIn) or providing job discovery, matching, or automated job applications.
- Integrating directly with My Service Canada Account (MSCA) or filing bi-weekly EI reports on a claimant's behalf.
- Offering legal advice, guaranteeing audit passage, or adjudicating EI eligibility rules.
- Collecting or storing Social Insurance Numbers (SIN) or acting as an official government record repository.
- Serving general career-coaching, resume-building, or recruiter CRM workflows outside EI job-search compliance record-keeping.
- Monetizing via paid subscriptions or paywalling core EI record-keeping or export functionality.
- Delivering hosted cloud accounts, French localization / Quebec Law 25 cloud infrastructure, or native mobile apps in v1 (explicitly sequenced for v2 after v1 validation).

## Success Metrics

- **Sustained weekly logging**: Percentage of active claimants who log job search activities at least once per week across their claim period (baseline: unknown — to be measured after v1 launch).
- **Low-friction capture**: Median time required to log a single job search activity compared to manual spreadsheet entry (baseline: unknown).
- **Audit-template completeness**: Percentage of exported audit-template documents containing all Service Canada-expected fields and meeting MSCA file constraints (unencrypted PDF under 5 MB) without manual reformatting (baseline: unknown).
- **Long-term record durability**: Percentage of users able to export/back up and retain their complete historical record independently across the 6-year window regardless of ongoing service availability (baseline: unknown).
- **Claimant audit confidence (qualitative)**: Self-reported reduction in uncertainty and stress around proving "reasonable and customary efforts" compared to spreadsheets, notebooks, or email folders (baseline: recurring confusion observed in community forums; no direct survey baseline).
- **Retention vs. status quo**: Percentage of target EI claimants who continue using LogHunt instead of reverting to spreadsheets, notebooks, or free trackers like Teal/Huntr during a claim (baseline: unknown).

## Cost of Inaction

If nothing is built, EI claimants continue relying on free, user-owned substitutes such as spreadsheets (Excel/Google Sheets), paper notebooks, email confirmation folders, or free job trackers (e.g., Teal, Huntr). For claimants who are never audited, the day-to-day cost of doing nothing is low. For claimants who are selected for an audit—potentially years later within the 6-year window—inaction leaves them facing continued confusion over qualifying activities, hours of stressful retroactive reconstruction, and significant financial downside (retroactive benefit repayment, interest, and penalties) if their proof is deemed insufficient. Because LogHunt is scoped as a free, open-source, local-first public utility in v1, the cost of building and operating v1 is low relative to this tail risk.

## Open Questions

- [NEEDS CLARIFICATION: What is the actual annual rate of Service Canada EI job-search-log audits or integrity interviews among regular beneficiaries?]
- [NEEDS CLARIFICATION: Does Service Canada issue a specific standardized job-search form code or layout during audits, or is any clean tabular summary covering its published fields accepted in practice?]
