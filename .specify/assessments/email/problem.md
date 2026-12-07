# Problem Definition: Friction in Logging Confirmed Job Applications Without Exposing the Full Inbox

- **Slug**: email
- **Created**: 2026-12-06T22:52:21-05:00
- **Inputs used**: intake.md | research.md | user input (user-forwarded email angle)

## Problem Statement

EI claimants who apply for jobs online receive confirmation emails in their inbox, yet must manually transcribe those details into LogHunt—creating friction, missed entries, and audit reconstruction risk during high-volume job searches. At the same time, claimants need a low-friction way to selectively hand off only the confirmation emails they choose, without exposing their entire personal inbox or requiring desktop file-export steps.

## Affected Users & Stakeholders

- **Users**: Service Canada EI regular benefits claimants — experience repetitive manual transcription after applying online, risk incomplete logs if audited, and may be unwilling to grant broad inbox read permissions to an external app.
- **Stakeholders**: LogHunt maintainers (open-source project) — responsible for upholding LogHunt's privacy-first constitution (zero server-side PII in local-first mode, zero SINs, strict input validation) and absorbing any infrastructure, security, or compliance costs of operating a free utility.
- **Stakeholders**: [NEEDS CLARIFICATION: Are there maintainers or sponsors willing to fund and operate any recurring mail-receiving/cloud infrastructure if a hosted option is pursued?]

## Goals

- Eliminate manual transcription of job application confirmation emails into LogHunt.
- Give claimants strict, per-email control over what enters LogHunt so unrelated personal emails are never exposed.
- Preserve LogHunt's zero-SIN guarantee, data minimization, and audit-readiness across Service Canada's 6-year retention window.

## Non-Goals

- Granting broad OAuth or IMAP read access to a user's entire personal email inbox.
- Replacing manual logging for offline or non-emailed EI job search activities (e.g., networking, phone calls, job fairs, resume prep, assessing opportunities).
- Retaining raw email bodies, unrelated personal messages, or any Social Insurance Numbers (SINs).
- Requiring paid subscriptions for core local-first claimants.

## Success Metrics

- **Logging time & friction**: Reduction in time/steps required to log a confirmed job application from an email confirmation compared to manual entry (baseline: unknown — v1 collects zero telemetry).
- **Capture accuracy**: Precision and recall of extracted organization, role, and date without false-positive entries or duplicates (baseline: unknown).
- **Privacy & trust**: Zero exposure of non-forwarded personal emails and zero SINs persisted in any record (baseline: 0 SINs stored in v1).
- **User adoption**: Percentage of active claimants who use selective email handoff without abandoning due to setup or privacy friction (baseline: unknown — `[NEEDS CLARIFICATION: How can adoption be evaluated without violating LogHunt's zero-telemetry rule?]`).

## Cost of Inaction

If nothing is built, claimants continue manually logging applications in LogHunt while keeping confirmation emails in their own inbox folders as secondary proof. Claimants who fall behind during active job searches still face hours of retroactive reconstruction if selected for a Service Canada audit, while LogHunt avoids new operational, security, and privacy-compliance burdens.

## Open Questions

- [NEEDS CLARIFICATION: Is there validated user demand for selective email forwarding over manual entry or client-side file/text capture?]
- [NEEDS CLARIFICATION: How does a managed/hosted receiving workflow reconcile with LogHunt's local-first, zero-server-PII v1 mode versus opt-in v2 cloud mode?]
- [NEEDS CLARIFICATION: What is the acceptable recurring operational cost and security/privacy compliance burden (e.g., PII-in-transit, spam/abuse, sender verification) for a free open-source project?]
- [NEEDS CLARIFICATION: How should forwarded or shared confirmations be reconciled with manually logged entries to prevent duplicates, and should users review entries before they are finalized?]
- [NEEDS CLARIFICATION: How can accidental SINs in forwarded email bodies or signatures be blocked before any data is persisted?]
