# Deployment & Cross-Origin Contract

**Feature**: `005-github-pages-publishing`  
**Date**: 2026-12-06

## 1. Static Frontend Artifact Contract (`dist/`)
- **Producer**: `npm run build` (`tsc --noEmit && vite build`)
- **Contents**: `index.html`, `404.html` (SPA fallback), `assets/*`, and `public/*` static files.
- **Exclusions**: Must contain zero files from `services/`, `infra/`, `.env*`, or server-side credentials.
- **CSP Header / Meta**: `connect-src 'self' <origin-of-VITE_API_BASE_URL>` when `VITE_API_BASE_URL` is set.

## 2. GitHub Pages Workflow Contract (`.github/workflows/deploy-pages.yml`)
- **Trigger**: Push to `main` (and manual `workflow_dispatch`).
- **Permissions**: `contents: read`, `pages: write`, `id-token: write`.
- **Inputs (Repository Variables)**:
  - `vars.VITE_BASE_PATH` (defaults to `/<repo-name>/` if unset)
  - `vars.VITE_API_BASE_URL` (Google Cloud API Gateway URL)

## 3. Cloud Backend CORS Contract (`services/api-gateway`)
- **Allowed Origins**: Configured via `CORS_ALLOWED_ORIGINS` (must include `https://<github-owner>.github.io`).
- **Allowed Methods**: `GET, POST, PUT, PATCH, DELETE, OPTIONS`
- **Allowed Headers**: `Content-Type, Authorization, X-Correlation-Id`
- **Preflight**: `OPTIONS` requests from allowed origins return `204` or `200` with `Access-Control-Allow-Origin` echoing the matched origin.
