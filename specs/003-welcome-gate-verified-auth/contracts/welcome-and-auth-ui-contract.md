# UI & Auth Verification Contracts (`003-welcome-gate-verified-auth`)

## 1. Welcome Page & Gate Contract
- **Initial Unauthenticated Render**:
  - `Layout` renders a Government of Canada-inspired header (crimson top accent bar, `LogHunt` title, `EI Job Search Record` subtitle, Sign In button, EI Guide button).
  - Main content renders `WelcomePage` (`role="region"`, heading `Employment Insurance Job Search Log`), featuring:
    - Brief plain-language description of LogHunt's purpose.
    - Non-affiliation disclaimer ("Independent open-source utility — not affiliated with Service Canada or the Government of Canada").
    - Privacy & SIN notice (encrypted cloud storage in Canada, never collects or stores a SIN).
    - Primary `Sign In / Create Account` CTA opening `AuthModal`.
  - `EntryForm`, `EntryList`, `SummaryBar`, `Audit Export`, and `Backup & Restore` MUST NOT render when `authUser === null` (outside explicit `storeOverride` unit-test harnesses).
- **Removed Copy & Metadata**:
  - Zero occurrences of `"Local-Only & Private"`, `"Temporary Memory Mode"`, `"Offline Mode"`, `"Switch to Local-Only Mode"`, or PWA install manifest/service-worker registration.

## 2. Mandatory Email Verification Contract
- `POST /api/v1/auth/register`:
  - Returns `202 Accepted` `{ accepted: true, autoVerified: false, message: "If this email is eligible, a verification link has been sent." }` when SMTP succeeds.
  - Returns `503 Service Unavailable` `{ code: "email_not_configured" | "email_delivery_failed" }` when SMTP is unconfigured or fails; no unverified user is activated.
- `POST /api/v1/auth/login`:
  - Rejects `pending_verification` / `emailVerified === false` accounts with `401` / `403` before issuing any token or cookie.
- `POST /api/v1/auth/verify-email`:
  - Accepts `{ token }`, marks `emailVerified = true` and `status = 'active'`, returns `200 { verified: true }`.
- URL token auto-detection in `AuthModal` (optional convenience):
  - When opened with `?verifyEmailToken=...`, `?magicToken=...`, or `?resetToken=...` in the browser URL, `AuthModal` opens automatically on the matching tab with the token prefilled so clicking email links works seamlessly.
