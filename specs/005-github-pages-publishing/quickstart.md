# Quickstart Validation Guide: GitHub Pages Publishing & Cloud Backend

**Feature**: `005-github-pages-publishing`  
**Date**: 2026-12-06

## Prerequisites
- Node.js 22+ and npm
- GitHub repository with GitHub Pages enabled (Source: **GitHub Actions**)
- Google Cloud backend deployed (e.g., Cloud Run `api-gateway` URL)

## 1. Local Build Verification (Subpath + Cloud Backend URL)
```bash
VITE_BASE_PATH=/loghunt/ VITE_API_BASE_URL=https://api.example.run.app npm run build
```
Verify:
- `dist/index.html` and `dist/404.html` both exist.
- `dist/index.html` references `/loghunt/assets/...` and includes `https://api.example.run.app` in its CSP `connect-src`.
- `dist/` contains no files from `services/` or `infra/`.

## 2. Preview & Deep-Link Check
```bash
npm run preview
```
Visit `http://127.0.0.1:4173/loghunt/` and verify the app loads without console or CSP errors.

## 3. GitHub Pages Rollout
1. In GitHub Repository **Settings → Secrets and variables → Actions → Variables**, set:
   - `VITE_API_BASE_URL` = your Google Cloud API Gateway URL
   - `VITE_BASE_PATH` = `/<repo-name>/` (or `/` if using a custom domain)
2. In Google Cloud Run (`api-gateway`), set `CORS_ALLOWED_ORIGINS` to `https://<github-username>.github.io`.
3. Push to `main` (or trigger **Deploy to GitHub Pages** via `workflow_dispatch`).
4. Open `https://<github-username>.github.io/<repo-name>/`, sign in, and verify data operations against the GCloud backend.
