# Implementation Plan: Welcome Gate, Cloud-Only Access & Mandatory Email Verification

**Branch**: `003-welcome-gate-verified-auth` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

## Summary

Convert LogHunt's entry experience to an authenticated cloud-only application fronted by a Government of Canada-inspired **Welcome Page** (`WelcomePage.tsx`), gating all EI job search logging, summary, and export features behind sign-in (`FR-001`–`FR-003`), removing all offline/local-only/PWA-install references (`FR-004`), and enforcing mandatory email verification before any email+password account becomes active (`FR-005`–`FR-006`).

## Technical Context

**Language/Version**: TypeScript 5.x (React 19, Vite 6, Tailwind CSS v4 frontend; Fastify 5 on Node.js 22 backend microservices)
**Primary Dependencies**: Existing `@loghunt/contracts`, `fastify`, `nodemailer`, `jose`, `zod`, `pg`, `jspdf` (removing `vite-plugin-pwa` build usage for offline install)
**Storage**: Authenticated cloud persistence (`records_db`, `identity_db`, `audit_db` via `CloudApiEntryStore` and `/api/v1/*`)
**Testing**: Vitest (unit/component/integration tests) + Playwright (desktop & mobile E2E)
**Target Platform**: Web application deployed via Docker Compose and GCP GKE Autopilot (`northamerica-northeast1`)
**Constraints**: Preserve Government of Canada-inspired civic styling with explicit non-affiliation disclaimer; never activate unverified email+password accounts; keep zero SIN collection and zero PII/token logging.

## Constitution Check

Evaluated against [LogHunt Constitution v1.1.0](../../.specify/memory/constitution.md):
- **I. Security-First Architecture**: PASS — Unauthenticated visitors cannot access logging/API views; no unverified account bypass.
- **II. User Privacy & Data Protection**: PASS — Explicit consent, zero SIN, zero PII in logs, Canadian cloud storage preserved.
- **III. Strict Input Validation**: PASS — All existing Zod schemas and SIN checks remain enforced.
- **IV. Microservice Architecture**: PASS — No cross-service coupling added; `identity-service` enforces email verification cleanly.
- **V. Authentication & RBAC**: PASS — Strengthens `FR-001` / `FR-005` by requiring `emailVerified: true` before activation.
- **VI. Comprehensive Documentation**: PASS — Updates GCP deployment docs with SMTP relay secret configuration (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`) required for mandatory verification.

## Project Structure & Touchpoints

```text
src/
├── App.tsx                         # Gate workspace behind authUser; remove local-first auto-boot
├── components/
│   ├── WelcomePage.tsx             # NEW: Gov-Canada-styled landing page with description, disclaimer & Sign In CTA
│   ├── Layout.tsx                  # Gov-Canada civic accent header; remove Local-Only/Offline/Memory banners
│   ├── AuthModal.tsx               # Support URL token prefill (?verifyEmailToken, ?magicToken, ?resetToken); strict verification flow
│   ├── AccountDrawer.tsx           # Remove "Switch to Local-Only Mode" and local-only labels
│   └── EntryForm.tsx               # Cloud-only error messaging (no local-only switch reference)
vite.config.ts                      # Remove VitePWA offline/install manifest & service worker generation
index.html                          # Remove PWA apple-mobile-web-app/offline install meta if present
services/identity-service/
└── src/
    ├── routes/auth.ts              # Enforce emailVerificationRequired=true (pending_verification until verified)
    └── server.ts                   # Default emailVerificationRequired=true
infra/k8s/overlays/gcp/
└── patches/identity-service.yaml   # Remove EMAIL_VERIFICATION_REQUIRED=false; configure SMTP env/secret refs
docs/runbooks/
└── gcp-gcloud-deployment.md        # Document SMTP relay configuration for verification & magic-link emails
tests/
├── integration/                    # Update frontend integration tests for authenticated gate (or storeOverride)
└── e2e/                            # Update E2E specs for Welcome Page gate + mandatory email verification
```

## Complexity Tracking

No Constitution violations.
