# Interface Contracts: Login Landing Page & Direct Account Access

**Feature**: `004-login-landing-page`
**Date**: 2026-12-06

## UI & Route Contract

1. **Unauthenticated Root (`/`)**:
   - Renders the Login Landing Page (`Login` / `Sign Up` toggle).
   - Does NOT render `EntryForm`, `EntryList`, `SummaryBar`, or any job-search records.
2. **Unauthenticated Deep Link / Protected Route**:
   - Redirects/renders the Login Landing Page.
3. **Authenticated Root (`/`)**:
   - Renders the Job-Search Logging Workspace (`Layout` + `SummaryBar` + `EntryForm` + `EntryList`).
4. **Sign Out Action**:
   - Clears active session state/token and returns the user to the Login Landing Page.

## Auth API Contract (`services/identity-service` via `services/api-gateway`)

- **`POST /auth/register`**:
  - Request: `{ email: string, password: string }`
  - Behavior: Validates input, checks uniqueness, creates `User Account` with `emailVerified: true`, and issues an active `Authentication Session` immediately.
  - Response `201 Created`: `{ user: { id, email, role, emailVerified: true }, token / session }`
  - Response `400 Bad Request`: Validation error (malformed email or weak password).
  - Response `409 Conflict`: Email already registered.

- **`POST /auth/login`**:
  - Request: `{ email: string, password: string }`
  - Behavior: Validates input, verifies credentials (no email-verification gate).
  - Response `200 OK`: `{ user: { id, email, role, emailVerified: true }, token / session }`
  - Response `401 Unauthorized`: Generic error message (`"Invalid email or password"`).

- **`POST /auth/logout`**:
  - Behavior: Invalidates/clears the current session.
  - Response `200 OK` / `204 No Content`.
