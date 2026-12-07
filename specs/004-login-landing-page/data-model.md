# Data Model: Login Landing Page & Direct Account Access

**Feature**: `004-login-landing-page`
**Date**: 2026-12-06

## Entities

### 1. User Account
Represents a registered user of LogHunt.
- **Fields**:
  - `id`: Unique identifier (UUID/string)
  - `email`: Unique, normalized email address (validated format)
  - `passwordHash`: Cryptographically hashed password (never stored or logged in plaintext)
  - `emailVerified`: Boolean — defaults to `true` immediately upon registration (email verification step removed for now)
  - `role`: User role (default `user`)
  - `createdAt`: ISO-8601 timestamp
- **Validation Rules**:
  - `email` MUST be a valid email format and unique across accounts.
  - `password` MUST meet minimum length/complexity rules at registration.
  - SIN MUST NEVER be collected or stored.

### 2. Authentication Session
Represents an active, authenticated session linking a user to their private job-search logging workspace.
- **Fields**:
  - `sessionId` / `token`: Signed session token
  - `userId`: Reference to `User Account.id`
  - `expiresAt`: ISO-8601 expiration timestamp
- **State Transitions**:
  - `Unauthenticated` -> `Authenticated`: On successful sign-in or immediate post-sign-up activation.
  - `Authenticated` -> `Unauthenticated`: On explicit sign-out or session expiration.

### 3. Job-Search Log Entry
Existing domain entity representing a user's recorded job-search activity.
- **Access Rule**: Readable, creatable, updatable, and deletable **only** when `Authentication Session` is `Authenticated` and `entry.userId === session.userId`.
