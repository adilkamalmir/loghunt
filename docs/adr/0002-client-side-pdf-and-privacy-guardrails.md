# ADR 0002: Client-Side PDF Generation & Privacy Guardrails

- **Status**: Accepted
- **Date**: 2026-12-06
- **Constitution**: LogHunt Constitution v1.1.0 (Principles I, II, III)

## Context

During a Service Canada EI audit, claimants submit job search records primarily via My Service Canada Account (MSCA) as unencrypted PDFs under 5 MB, or by mail/in-person drop-off. Mailed submissions ask for a Social Insurance Number (SIN) on paper, which would create severe liability if collected or stored in software.

## Decision

1. **Client-Side PDF Generation**: Use `jsPDF` + `jspdf-autotable` with standard core PDF fonts (`Helvetica`) in Landscape US Letter format to generate unencrypted PDFs in-browser, keeping 500-entry exports well under 5 MB and under 3 seconds. Include a blank handwritten SIN box on the PDF without ever collecting or storing SINs in the app.
2. **OWASP CSV Neutralization**: Prefix any CSV cell whose raw or trimmed value begins with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'` before RFC 4180 quoting.
3. **Permanent SIN Prohibition & Input Guardrails**: Enforce Zod allow-list validation across all inputs, restrict URLs to `http:`/`https:`, and block saving or exporting if a 9-digit Canadian SIN pattern is detected (`(?<!\d)\d{3}(?:[\s-]\d{3}[\s-]\d{3}|\d{6})(?!\d)`), while avoiding false positives on 10-digit North American phone numbers.
4. **Zero-Network Production Hardening**: Inject a strict Content Security Policy in production builds (`connect-src 'self'`, `script-src 'self'`, `object-src 'none'`) and precache local assets only for offline use.

## Consequences

- **Positive**: Deterministic, testable MSCA-ready exports with zero server processing and strong protection against XSS, CSV formula injection, and accidental SIN storage.
- **Trade-off**: Core PDF fonts limit styling to standard Latin typography in v1; bilingual/accented French PDFs in v2 should evaluate subsetted fonts within the 5 MB MSCA budget.
