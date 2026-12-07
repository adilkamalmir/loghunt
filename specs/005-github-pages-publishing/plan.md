# Implementation Plan: GitHub Pages Publishing & Cloud Backend Separation

**Branch**: `005-github-pages-publishing` | **Date**: 2026-12-06 | **Spec**: [spec.md](file:///Users/adilmir/sdd_lab/loghunt/specs/005-github-pages-publishing/spec.md)  
**Input**: Feature specification from `/specs/005-github-pages-publishing/spec.md`

## Summary

Configure the repository so the static React/Vite frontend (`src/`, `public/`, `index.html`) builds cleanly with configurable subpath routing (`VITE_BASE_PATH`), SPA `404.html` fallback, and dynamic CSP `connect-src` for the Google Cloud backend (`VITE_API_BASE_URL`), and publishes automatically to GitHub Pages via `.github/workflows/deploy-pages.yml`. Meanwhile, `services/` and `infra/` remain independently deployable to Google Cloud with explicit CORS allow-listing (`CORS_ALLOWED_ORIGINS`) for the GitHub Pages origin.

## Technical Context

**Language/Version**: TypeScript 5.8, Node.js 22  
**Primary Dependencies**: Vite 6, React 19, Tailwind CSS v4 (frontend); Fastify/Node microservices in `services/` (backend)  
**Storage**: Browser IndexedDB (local-first mode) + Google Cloud backend persistence (`services/`)  
**Testing**: Vitest (unit/integration), Playwright (E2E)  
**Target Platform**: GitHub Pages (static frontend) + Google Cloud Run (backend microservices)  
**Project Type**: Monorepo (static SPA frontend + backend microservices)  
**Performance Goals**: Automated GitHub Pages build & deploy < 5 minutes; zero 404s on asset/route loads  
**Constraints**: Strict CSP (`connect-src` allow-list only, no `*`), explicit CORS origin allow-list, zero backend code/secrets in `dist/`  
**Scale/Scope**: Single-repo frontend publishing + cross-origin connection to existing GCloud backend

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Security-First Architecture**: PASS — `connect-src` CSP only allows `'self'` plus the explicit `VITE_API_BASE_URL` origin; backend `CORS_ALLOWED_ORIGINS` uses an explicit allow-list (no `*`); no secrets in `dist/`.
- **II. User Privacy & Data Protection**: PASS — Local-first mode continues to work offline on GitHub Pages with zero server PII; cloud mode uses HTTPS to GCloud.
- **III. Strict Input Validation**: PASS — Build-time `VITE_API_BASE_URL` origin parsing validates URL format before injecting into CSP.
- **IV. Microservice Architecture**: PASS — `services/` and `infra/` remain independently deployable to Google Cloud; frontend is decoupled as a static artifact.
- **V. Authentication & RBAC**: PASS — Auth/RBAC remains enforced by `services/api-gateway` and `services/identity-service` in Google Cloud.
- **VI. Comprehensive Documentation**: PASS — `README.md` and `docs/` will be updated with GitHub Pages publishing, GCloud backend deployment, and rollout instructions.

## Project Structure

### Documentation (this feature)

```text
specs/005-github-pages-publishing/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── deployment-contract.md
└── checklists/
    └── requirements.md
```

### Source Code (repository root)

```text
.github/
└── workflows/
    └── deploy-pages.yml          # Automated GitHub Pages build & deploy
vite.config.ts                    # Configurable base path, dynamic CSP connect-src, 404.html fallback
src/                              # Static frontend SPA (unchanged structure)
public/                           # Static public assets
services/
└── api-gateway/                  # CORS_ALLOWED_ORIGINS support for GitHub Pages origin
infra/                            # Google Cloud deployment configs (independent)
README.md                         # Updated with GitHub Pages + GCloud split & rollout guide
```

## Rollout Phases

1. **Frontend Build & Routing Readiness**:
   - Update `vite.config.ts` to support `VITE_BASE_PATH` (default `/`), extract origin from `VITE_API_BASE_URL` into `PRODUCTION_CSP` `connect-src`, and emit `dist/404.html` as an SPA fallback.
   - Verify frontend API client reads `VITE_API_BASE_URL` cleanly without hardcoded localhost/cloud URLs.
2. **Backend CORS Readiness**:
   - Verify/update `services/api-gateway` to read `CORS_ALLOWED_ORIGINS` and allow requests from `https://<user>.github.io`.
3. **GitHub Pages CI/CD Workflow**:
   - Add `.github/workflows/deploy-pages.yml` using `actions/checkout`, `actions/setup-node`, `npm ci`, `npm run build` (with `VITE_BASE_PATH` and `VITE_API_BASE_URL`), `actions/upload-pages-artifact`, and `actions/deploy-pages`.
4. **Documentation & Rollout Verification**:
   - Update `README.md` with repository layout, GitHub Pages setup (Settings → Pages → GitHub Actions, Repository Variables), and GCloud CORS configuration.
   - Run local build verification (`npm run build`, `npm test`, `npm run typecheck`) and verify `dist/` contents.
   - Roll out: enable GitHub Pages, set `VITE_API_BASE_URL` / `VITE_BASE_PATH` variables, set `CORS_ALLOWED_ORIGINS` on Cloud Run, push to `main`, and verify live site + backend connectivity.
