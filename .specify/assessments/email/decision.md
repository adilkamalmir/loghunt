# Decision: Selective Email Confirmation Capture for Job Application Logging

- **Slug**: email
- **Decided**: 2026-12-06T22:53:32-05:00
- **Verdict**: go
- **Artifacts reviewed**: intake.md | research.md | problem.md | concept.md

## Scorecard

| Criterion | Rating | Justification |
|-----------|--------|---------------|
| Problem validity | adequate | Claimants rely on confirmation emails as informal proof and face transcription/audit friction, while needing per-email control without exposing their full inbox (`problem.md`, `research.md`). |
| Evidence strength | adequate | Strong internal architectural/constitutional evidence and external OAuth/CASA & forwarding-vs-OAuth evidence; direct user telemetry is absent due to v1 zero-telemetry (`research.md`). |
| Value vs. inaction | adequate | Option A reduces transcription friction at $0 recurring cost; Option B (managed forwarding) avoids OAuth/CASA fees for v2 cloud users at moderate operational cost (`concept.md`). |
| Feasibility / appetite | strong | Option A is `small` (days) and runs in-browser; Option B is `medium` (weeks) via a managed inbound webhook for v2 cloud mode (`concept.md`). |
| Strategic fit | strong | Option A aligns 100% with local-first, zero-server-PII, zero-SIN guarantees; Option B avoids inbox OAuth while requiring opt-in v2 cloud mode (`concept.md`, `.specify/memory/constitution.md`). |
| Risk posture | adequate | Both options eliminate full-inbox OAuth exposure and CASA fees; Option A keeps raw email on-device, while Option B requires strict sender/alias verification, zero raw-body persistence, and SIN filtering before staging (`concept.md`). |

## Verdict & Rationale

**Go — scoped to Option A (Client-Side Email File / Paste Drop) first**, with **Option B (Managed Inbound Email Forwarding)** approved as a viable `medium`-appetite v2 cloud-mode follow-on (while direct inbox OAuth remains **rejected**). Option A solves the core transcription problem across both v1 local-first and v2 cloud modes with `small` effort, zero server-side PII, and $0 recurring cost. User-managed forwarding (Option B) is a much safer and cheaper alternative to inbox OAuth—eliminating Google CASA fees ($499–$5,400+/year) and full-inbox exposure—and can be specified as a follow-on once inbound-mail hosting and sender-verification requirements for v2 cloud mode are confirmed.

## If needs-clarification

- N/A (verdict is `go` for Option A; Option B is a follow-on candidate for v2 cloud mode).

## If go — Handoff to `/speckit-specify`

- **Problem**: EI claimants who receive job application confirmation emails must manually transcribe details into LogHunt, creating friction and missed entries, yet need strict per-email control without exposing their full personal inbox.
- **Chosen approach**: Option A — Client-Side Email File / Paste Drop (drag-and-drop `.eml` or paste confirmation email text in the browser; extract organization, role, date, and job link locally on-device; enforce the mandatory SIN check; pre-fill a draft `JobSearchEntry` for user review and one-click save). Optionally follow up with Option B (Managed Inbound Email Forwarding) in a separate v2 cloud spec.
- **In scope / out of scope**:
  - **In scope**: Client-side `.eml` upload and raw email text paste; local heuristic extraction into a staged draft entry; mandatory 9-digit SIN scan and input validation before saving; offline v1 local-first compatibility.
  - **Out of scope**: Direct OAuth/IMAP inbox access, background inbox polling, persisting raw email bodies/headers on any server, unattended auto-saving without user review, and non-emailed EI activity categories.
- **Success metrics**: Reduced time/steps to log a confirmed application compared to manual entry; accurate extraction without false-positive entries or duplicates; zero exposure of non-shared emails and zero SINs persisted.
- **Carried-forward open questions**:
  - [NEEDS CLARIFICATION: Should initial delivery support `.eml` upload, pasted email text, or both?]
  - [NEEDS CLARIFICATION: Which ATS/job-board confirmation formats (e.g., LinkedIn, Indeed, Greenhouse, Workday, Ashby, Job Bank) should be prioritized for extraction heuristics?]
  - [NEEDS CLARIFICATION: How should potential duplicates with already-logged entries (same organization, position, and date) be surfaced during the review step?]
  - [NEEDS CLARIFICATION: For a potential v2 Option B follow-on, are maintainers willing to operate a managed inbound-email webhook (with SPF/DKIM/alias verification and zero raw-body retention)?]
