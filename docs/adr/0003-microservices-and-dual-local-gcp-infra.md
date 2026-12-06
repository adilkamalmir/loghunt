# ADR 0003: Bounded-Context Microservices and Dual Local/GCP Infrastructure

- **Status**: Accepted
- **Date**: 2026-12-06
- **Context**: LogHunt v2 adds optional cloud persistence, multi-method authentication, RBAC, and tamper-evident security auditing while preserving v1's zero-account local-first IndexedDB workspace and targeting both local developer workstations and Google Cloud Platform (GCP) in Canada (`northamerica-northeast1` / Montreal).

## Decision
1. **Four Bounded-Context Microservices + Shared Contracts (`@loghunt/contracts`)**:
   - `api-gateway`: Public ingress, helmet/CORS, tiered rate limiting, body size enforcement, Ed25519 JWKS verification, circuit-breaking HTTP proxy.
   - `identity-service` (`identity_db`): Users, `argon2id` credentials, consent records, rotating `HttpOnly` refresh sessions, Google OIDC PKCE, JWKS endpoint, admin role directory.
   - `records-service` (`records_db`): Claimant-only encrypted EI job search records and `1.0.0` portable backup export/import.
   - `audit-service` (`audit_db`): Append-only SHA-256 hash-chained PII-free security audit ledger.
2. **Database-per-Service Isolation**: Three separate PostgreSQL 16 databases (`identity_db`, `records_db`, `audit_db`) with no cross-database joins or shared tables.
3. **Dual Deployment Targets**:
   - **Local**: `infra/docker/docker-compose.yml` running Nginx (`web`), the 4 Node.js 22 Fastify services, 3 PostgreSQL 16 containers, and MailHog/Mailpit SMTP capture.
   - **GCP**: Kustomize manifests (`infra/k8s/base` + `infra/k8s/overlays/gcp`) targeting **GKE Autopilot** in `northamerica-northeast1` with Cloud SQL (Private IP), Secret Manager CSI mounts, NetworkPolicies (default-deny internal ingress), and ManagedCertificates.

## Consequences
- **Positive**: Strict failure isolation, independent scaling, zero cross-service data leakage, Canadian data residency (`northamerica-northeast1`), and identical API contracts locally and in GCP.
- **Trade-off**: Cross-service account deletion requires an authenticated internal service call (`records:purge`) before cascading `identity_db` deletion, and local development requires Docker Compose for full multi-service runs (mitigated by in-memory `Fastify.inject` test harness for fast Vitest/Playwright runs).
