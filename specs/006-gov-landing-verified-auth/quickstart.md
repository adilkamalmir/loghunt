# Quickstart & End-to-End Validation Guide

**Feature**: `006-gov-landing-verified-auth`  
**Date**: 2026-12-06

## Prerequisites

- Node.js 22+ and npm installed (`npm install` completed at repo root).
- For full backend integration tests: PostgreSQL and SMTP/test mailer configured (or existing Vitest service test harness).

## Validation Commands

1. **Typecheck across frontend, contracts, and all microservices**:
   ```bash
   npm run typecheck
   ```
   Expected: Exits with code `0` and zero TypeScript errors.

2. **Unit & Service Integration Tests**:
   ```bash
   npm test
   ```
   Expected: All Vitest suites pass, covering:
   - `WelcomePage` renders Canadian public-service styling, independence disclaimer, working source code link (`https://github.com/adilkamalmir/loghunt`), and sign-in/create-account actions.
   - `AuthModal` renders only Sign In and Create Account (plus reset if retained, with zero magic-link tab or `magicToken` flow).
   - `identity-service` registration creates `pending_verification` accounts, dispatches verification token, blocks login before verification, activates on `POST /v1/auth/verify-email`, supports resend, and rejects invalid/expired/reused tokens.
   - `identity-service` and `api-gateway` allow authenticated `POST /v1/auth/change-password` with valid current password, reject wrong current password or identical new password, and accept only the new password on subsequent login.

3. **Production Build**:
   ```bash
   npm run build
   ```
   Expected: Clean Vite production bundle with zero build errors.

4. **End-to-End Browser Verification (Playwright)**:
   ```bash
   npm run test:e2e
   ```
   Expected:
   - Unauthenticated visitor sees the Gov-Canada-style welcome page with the source code link and Sign In / Create Account entry point (no magic-link option).
   - Visitor creates an account, cannot sign in before email verification, activates via verification link, signs in, changes password in Account settings, signs out, and signs back in with the new password.
