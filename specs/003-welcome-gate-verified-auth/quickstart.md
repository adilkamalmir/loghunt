# Quickstart & Validation Guide (`003-welcome-gate-verified-auth`)

## 1. Automated Verification
```bash
npm run typecheck
npm run test
npm run build
npm run test:e2e
```

## 2. End-to-End Validation Scenarios
1. **Welcome Gate (`SC-001`, `SC-003`)**:
   - Open `/` unauthenticated.
   - Confirm `WelcomePage` is visible with Government of Canada-inspired styling, non-affiliation disclaimer, and `Sign In / Create Account` CTA.
   - Confirm `Log Job Search Activity`, `Audit Export`, `Backup & Restore`, `"Local-Only"`, `"Offline Mode"`, and PWA install manifest are absent.
2. **Mandatory Email Verification (`SC-002`)**:
   - Open `AuthModal` → `Create Account`, accept consent, register.
   - Confirm `202` response (`autoVerified: false`) and Email Verification Token prompt.
   - Attempt to sign in before verifying → confirm `401` denial.
   - Verify email with the token from Mailpit / test mailer → confirm `200` and subsequent sign-in opens the EI logging workspace.
3. **Sign-Out Gate Return**:
   - Click `Account` → `Sign Out` → confirm immediate return to `WelcomePage`.
