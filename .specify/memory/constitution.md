<!--
Sync Impact Report
- Version change: 1.0.0 -> 1.1.0 (dual-mode clarification: local-first client mode vs. optional backend microservices & RBAC)
- Modified principles:
  - II. User Privacy & Data Protection: added explicit local-first zero-server-PII rule and permanent SIN prohibition
  - IV. Microservice Architecture: scoped to all backend/cloud services; explicitly permits standalone local-first client mode
  - V. Authentication & Role-Based Access Control (RBAC): scoped to backend services, cloud-stored resources, and remote endpoints; zero-account local-first client mode requires no auth/RBAC
- Added sections/constraints:
  - Security & Architectural Constraints -> Dual-Mode Portability
- Removed sections: None
- Follow-up TODOs: None (remove this Sync Impact Report comment before committing)
-->

# LogHunt Constitution

## Core Principles

### I. Security-First Architecture (NON-NEGOTIABLE)

Security MUST be treated as a foundational design requirement rather than a post-implementation add-on across every component of LogHunt.

- Every feature, endpoint, data store, and inter-service interface MUST default to secure, deny-by-default configurations.
- All threats, attack surfaces, and trust boundaries MUST be identified during design before implementation begins.
- Dependencies MUST be kept minimal, pinned, and routinely audited for known vulnerabilities before release.
- Secrets, credentials, and cryptographic keys MUST NEVER be hardcoded in source control, configuration templates, logs, or error responses.
- Error handling MUST fail closed and MUST NOT disclose stack traces, internal topology, SQL statements, or sensitive state to callers.

*Rationale*: LogHunt handles sensitive personal Employment Insurance (EI) job-search records; any security regression directly compromises user trust and legal compliance.

### II. User Privacy & Data Protection (NON-NEGOTIABLE)

User privacy MUST govern all data collection, storage, processing, retention, and sharing decisions.

- Services MUST enforce data minimization: collect and retain only data strictly required to track EI job-search efforts.
- Personally Identifiable Information (PII) and sensitive user records MUST be encrypted in transit (TLS 1.2+ / mTLS internally) and at rest using strong, industry-standard algorithms.
- PII, authentication tokens, session identifiers, and user-submitted record payloads MUST NEVER be written to application logs, metrics, traces, or analytics streams.
- Users MUST retain control over their data, including clear visibility into stored records and support for secure export and deletion.
- Third-party telemetry or data sharing MUST NOT be introduced without explicit user consent and documented privacy review.
- In local-first client mode, user job-search records MUST remain exclusively on the user's device with zero server-side PII collection or transmission; Social Insurance Numbers (SIN) MUST NEVER be collected or stored in any mode.

*Rationale*: Job-search and EI tracking records reveal private employment and financial circumstances that require strict confidentiality and isolation.

### III. Strict Input Validation

All untrusted data entering any boundary—whether from end users, external APIs, webhooks, message queues, or peer microservices—MUST be rigorously validated before processing.

- Every service boundary MUST validate inputs against explicit, versioned schemas (type, length, range, format, and allow-listed values) at the entry point.
- Validation MUST follow an allow-list approach rather than block-list filtering and MUST reject malformed or unexpected payloads with consistent, non-leaking validation errors.
- Data passed to databases, shells, templates, file paths, or HTML outputs MUST use parameterized queries, safe serialization, and context-appropriate output encoding to eliminate injection and XSS classes of vulnerabilities.
- File uploads, query filters, and pagination parameters MUST enforce explicit size, rate, and complexity bounds to prevent resource exhaustion.

*Rationale*: Unvalidated inputs are the primary vector for injection, privilege escalation, data corruption, and denial-of-service defects.

### IV. Microservice Architecture

All backend and cloud services of LogHunt MUST be structured as independently deployable, loosely coupled microservices organized around clear business domains. A standalone local-first client mode operating entirely on the user's device without server-side persistence is explicitly permitted without backend microservices.

- Each backend microservice MUST own its domain logic and its private data store; direct cross-service database access is strictly prohibited.
- Inter-service communication MUST occur exclusively through explicitly defined, versioned contracts (HTTP/REST, gRPC, or asynchronous event schemas).
- Each service MUST be independently buildable, testable, deployable, and scalable without requiring lockstep releases of unrelated services.
- Services MUST implement resilience patterns (timeouts, bounded retries, circuit breakers, and graceful degradation) so failures in one service do not cascade across the platform.
- Shared code across services MUST be limited to narrowly scoped, versioned libraries (e.g., contracts, logging/auth primitives) and MUST NOT create hidden runtime coupling.

*Rationale*: Clear service boundaries isolate security blast radii, enable independent scaling and verification, and enforce clean separation of responsibilities.

### V. Authentication & Role-Based Access Control (RBAC)

Every protected backend service, cloud-stored resource, and multi-user or shared remote endpoint MUST require verified identity and explicit role-based authorization. A zero-account local-first client mode storing data solely on the user's device requires no authentication or RBAC until the user opts into remote/backend services.

- All non-public endpoints and internal service-to-service calls MUST enforce strong authentication (e.g., short-lived cryptographically signed tokens or mTLS).
- Authorization MUST enforce Role-Based Access Control (RBAC) with least-privilege defaults; every endpoint and domain action MUST declare its required role(s) and permissions explicitly.
- Object-level ownership checks MUST be enforced alongside role checks so authenticated users can access or mutate only records they are authorized to manage (preventing IDOR/BOLA).
- Role assignments, privilege changes, authentication failures, and sensitive administrative actions MUST emit tamper-evident security audit events.
- Authentication and authorization checks MUST be enforced centrally at API boundaries and verified again at the owning microservice (defense in depth).

*Rationale*: Combining centralized identity verification with fine-grained RBAC and ownership enforcement prevents unauthorized access and lateral movement across services.

### VI. Comprehensive Documentation

Every service, API contract, architectural decision, security control, and operational workflow MUST be thoroughly documented alongside the code.

- Each microservice MUST maintain an up-to-date README covering its purpose, bounded context, dependencies, environment configuration, local setup, and test execution.
- All external and internal APIs, event schemas, and RBAC permission matrices MUST be documented using machine-readable specifications (e.g., OpenAPI, Protobuf, AsyncAPI) kept synchronized with implementation.
- Significant architectural and security design choices MUST be recorded as Architecture Decision Records (ADRs) explaining context, options considered, and trade-offs.
- Operational runbooks, deployment topologies, incident-response procedures, and data-privacy flows MUST be documented and updated whenever system behavior changes.
- Documentation updates MUST be delivered in the same pull request as the corresponding code or schema change; undocumented features are considered incomplete.

*Rationale*: Microservice systems with strict security and privacy requirements cannot be safely operated, audited, or evolved without accurate, living documentation.

## Security & Architectural Constraints

- **Zero-Trust Internal Networking**: Microservices MUST NOT rely solely on network perimeter trust; inter-service requests MUST carry authenticated identity and verify caller permissions.
- **Secret & Key Management**: Production secrets and signing keys MUST be managed via a dedicated secret manager with defined rotation policies.
- **Data Isolation**: User data MUST be strictly partitioned by authenticated subject/tenant identity at the query and storage layers.
- **Standardized Observability**: Every microservice MUST emit structured logs (redacted of PII and secrets), health/readiness endpoints, and correlation IDs to support security auditing and troubleshooting.
- **Contract Versioning**: Breaking changes to any service API or event schema MUST increment the major contract version and provide a documented migration path.
- **Dual-Mode Portability**: Local-first clients and backend microservices MUST share a versioned, portable export/backup schema so users can migrate between local-first and optional cloud-synced modes and retain offline records independently across Service Canada's 6-year retention window.

## Development Workflow & Quality Gates

Every specification, architectural plan, and pull request MUST pass the following gates prior to merge:

1. **Constitution Compliance Check**: Verify alignment with all six Core Principles; any deviation MUST be documented with explicit rationale and approved through the amendment process.
2. **Security & Privacy Review**: Confirm threat considerations, secret hygiene, PII redaction, and encryption requirements are satisfied.
3. **Input Validation & Security Testing**: Automated tests MUST verify schema validation, malformed/boundary inputs, injection resistance, authentication failure paths, and RBAC/object-ownership denials.
4. **Contract & Service Isolation Verification**: Automated contract tests MUST validate all modified inter-service APIs and event schemas without cross-service database coupling.
5. **Documentation Completeness Gate**: Pull requests introducing or altering services, endpoints, roles, schemas, or architecture MUST include corresponding updates to READMEs, API specs, ADRs, or runbooks before approval.

## Governance

This constitution supersedes all informal practices, templates, and ad-hoc engineering conventions across the LogHunt repository.

- **Amendment Procedure**: Any change to this constitution MUST be proposed via a dedicated pull request containing the updated constitution text, a rationale for the change, an impact assessment across existing services and specs, and a migration plan for any affected components. Amendments require explicit maintainer approval before merge.
- **Versioning Policy**: This document follows semantic versioning (`MAJOR.MINOR.PATCH`):
  - `MAJOR`: Backward-incompatible removals, weakenings, or redefinitions of core principles or governance rules.
  - `MINOR`: Addition of new principles/sections or materially expanded mandatory guidance.
  - `PATCH`: Non-semantic clarifications, wording improvements, or typo corrections.
- **Compliance Review**: All feature specifications, implementation plans, code reviews, and release checklists MUST verify compliance with this constitution. Any justified complexity or temporary exception MUST be explicitly recorded in the relevant plan or ADR with an expiration condition.

**Version**: 1.1.0 | **Ratified**: 2026-12-06 | **Last Amended**: 2026-12-06
