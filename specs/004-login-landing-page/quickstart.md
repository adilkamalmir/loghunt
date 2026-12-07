# Quickstart Validation Guide: Login Landing Page & Direct Account Access

**Feature**: `004-login-landing-page`
**Date**: 2026-12-06

## Prerequisites
- Node.js and npm dependencies installed (`npm install`).

## Validation Commands

1. **Typecheck**:
   ```bash
   npm run typecheck
   ```
2. **Unit & Integration Tests**:
   ```bash
   npm test
   ```
3. **End-to-End Tests**:
   ```bash
   npm run test:e2e
   ```

## End-to-End Validation Scenarios

1. **Unauthenticated Landing**: Open the app root URL in a clean browser context -> verify the login page is displayed and no job-search logging UI is visible.
2. **Direct Sign-Up (No Email Verification)**: Switch to sign-up, submit a new email and password -> verify immediate access to the job-search logging workspace without any email verification prompt.
3. **Log Search Work**: While signed in, create a job-search log entry -> verify it appears in the entry list.
4. **Sign Out**: Click Sign Out -> verify return to the login landing page and inability to view job-search entries without signing back in.
