# Research: GitHub Pages Publishing & Cloud Backend Separation

**Feature**: `005-github-pages-publishing`  
**Date**: 2026-12-06

## 1. GitHub Pages Static Hosting & Subpath Routing

- **Decision**: Build the Vite React SPA with a configurable `base` path (`VITE_BASE_PATH`, defaulting to `/` for local dev and `/<repo>/` for GitHub Pages project sites) and generate a `dist/404.html` fallback (copy of `index.html` or lightweight SPA redirect) so direct navigation and browser refreshes on sub-routes resolve to the React app.
- **Rationale**: GitHub Pages serves static files from `https://<user>.github.io/<repo>/` by default. Without `base` configured, absolute asset URLs (`/assets/...`) 404. Without `404.html`, refreshing a client-side route returns GitHub Pages' default 404 page.
- **Alternatives considered**:
  - Hash routing (`#/...`): Avoids `404.html`, but changes URLs and breaks clean path-based deep links.
  - Custom domain only: Requires DNS setup and is not guaranteed for all maintainers.

## 2. Frontend-to-GCloud Backend Connectivity & CSP

- **Decision**: Parameterize the backend API base URL via `VITE_API_BASE_URL` at build time (passed from GitHub Actions repository variables `vars.VITE_API_BASE_URL`) and dynamically include its origin in `PRODUCTION_CSP` (`connect-src 'self' <backend-origin>`) in `vite.config.ts`.
- **Rationale**: Currently `vite.config.ts` hardcodes `connect-src 'self'`, which blocks browser `fetch` calls from `https://<user>.github.io` to a Google Cloud Run / Cloud Load Balancer origin. Injecting the configured origin at build time keeps the CSP strict (no wildcard `*`) while allowing the specific cloud backend.
- **Alternatives considered**:
  - `connect-src *` or `https:`: Violates Constitution Principle I (Security-First, deny-by-default).
  - Hardcoding the Cloud Run URL in source: Violates FR-004 and couples source code to a single environment.

## 3. Cloud Backend CORS Configuration

- **Decision**: Configure `services/api-gateway` CORS middleware to allow the GitHub Pages origin (`https://<user>.github.io`) via an environment variable (`CORS_ALLOWED_ORIGINS`), defaulting to localhost origins for local development.
- **Rationale**: Browsers enforce CORS on cross-origin requests from GitHub Pages to Google Cloud. Using an allow-list environment variable (`CORS_ALLOWED_ORIGINS`) preserves deny-by-default security and supports both local dev and production GitHub Pages origins.
- **Alternatives considered**:
  - `Access-Control-Allow-Origin: *`: Unsafe for authenticated/credentialed requests and violates Principle I.

## 4. Repository Layout & Build Isolation

- **Decision**: Keep the existing monorepo workspace structure (`src/` + `public/` + `index.html` for frontend; `services/` + `packages/contracts/` + `infra/` for GCloud backend) and ensure `vite build` outputs strictly client-side static assets into `dist/` without bundling `services/` or `infra/`. Add `.github/workflows/deploy-pages.yml` for automated GitHub Pages deployment and keep GCloud deployment scripts/workflows independent.
- **Rationale**: The repo already separates `src/` (frontend) from `services/` (backend) and `infra/` (GCP). Moving every file into a `frontend/` subfolder would churn all existing imports, tests, and Playwright/Vitest configs unnecessarily; instead, documenting the boundary, isolating the build/deploy workflows, and verifying `dist/` contents achieves clean separation with minimal risk.
- **Alternatives considered**:
  - Moving `src/`, `index.html`, `public/` into `apps/web/`: High churn for existing specs (`001`–`004`), Vitest, Playwright, and `tsconfig.json` with no functional benefit over clean build/workflow separation.
