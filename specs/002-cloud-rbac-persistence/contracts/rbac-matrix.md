# RBAC Permission Matrix: LogHunt v2

**Feature**: `002-cloud-rbac-persistence` | **Date**: 2026-12-06 | **Constitution**: Principle V (Auth & RBAC) & Principle VI (Documentation)

Every protected endpoint enforces **defense in depth**: authenticated identity and required role are verified at `services/api-gateway` AND re-verified inside the owning microservice alongside object-level ownership (`owner_id === sub`). Default decision is **deny**.

| Route / Action | Owning Service | Allowed Roles | Ownership Check | Admin Allowed? | Audit Event Emitted |
|----------------|----------------|---------------|-----------------|----------------|---------------------|
| `GET /api/v1/health` | `api-gateway` | `anonymous`, `claimant`, `admin` | N/A | Yes | None |
| `POST /api/v1/auth/register` | `identity-service` | `anonymous` | N/A | N/A | `account.registered`, `account.consent.granted` |
| `POST /api/v1/auth/login`, `/magic-link/*`, `/google/*` | `identity-service` | `anonymous` | N/A | N/A | `auth.login.succeeded` / `auth.login.failed` / `auth.magic_link.*` |
| `POST /api/v1/auth/logout`, `/logout-all` | `identity-service` | `claimant`, `admin` | `session.userId === sub` | Yes (own session only) | `session.revoked` / `session.revoked_all` |
| `GET /api/v1/account` | `identity-service` | `claimant`, `admin` | `user.id === sub` | Yes (own account only) | None |
| `DELETE /api/v1/account` | `identity-service` → `records-service` | `claimant`, `admin` (blocked if last admin) | `user.id === sub` | Own account only (not last admin) | `records.purged`, `account.deleted` |
| `GET /api/v1/entries` | `records-service` | `claimant` | `WHERE owner_id = sub` | **NO (403 Denied)** | On denial: `rbac.access.denied` |
| `POST /api/v1/entries` | `records-service` | `claimant` | Forced `owner_id = sub` | **NO (403 Denied)** | On denial: `rbac.access.denied` |
| `PUT /api/v1/entries/:id` | `records-service` | `claimant` | `WHERE owner_id = sub AND id = :id` | **NO (403 Denied)** | On denial/IDOR: `rbac.access.denied` |
| `DELETE /api/v1/entries/:id` | `records-service` | `claimant` | `WHERE owner_id = sub AND id = :id` | **NO (403 Denied)** | On denial/IDOR: `rbac.access.denied` |
| `GET /api/v1/backup/export` | `records-service` | `claimant` | `WHERE owner_id = sub` | **NO (403 Denied)** | On denial: `rbac.access.denied` |
| `POST /api/v1/backup/import` | `records-service` | `claimant` | Forced `owner_id = sub` | **NO (403 Denied)** | `records.backup.imported` / on denial: `rbac.access.denied` |
| `GET /api/v1/admin/users` | `identity-service` | `admin` | N/A (redacted metadata only) | Yes | On denial: `rbac.access.denied` |
| `PUT /api/v1/admin/users/:userId/roles` | `identity-service` | `admin` | Last-admin guard enforced | Yes | `rbac.role.changed` / on denial: `rbac.access.denied` |
| `GET /api/v1/admin/audit-events` | `audit-service` | `admin` | N/A (zero PII) | Yes | On denial: `rbac.access.denied` |
| `GET /api/v1/admin/audit-events/verify` | `audit-service` | `admin` | N/A | Yes | On denial: `rbac.access.denied` |
| `DELETE /internal/v1/users/:userId/records` | `records-service` | `internal-service` (`scope: records:purge`, `sub: identity-service`) | Verified service JWT | **NO** | `records.purged` |
| `POST /internal/v1/audit-events` | `audit-service` | `internal-service` (`scope: audit:write`) | Verified service JWT | **NO** | Appends event |
