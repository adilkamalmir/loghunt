# Data Model: GitHub Pages Publishing & Cloud Backend Separation

**Feature**: `005-github-pages-publishing`  
**Date**: 2026-12-06

This feature is primarily a deployment, build-configuration, and repository-boundary arrangement; it introduces no new persistent domain entities. The configuration entities below govern the build and runtime boundary between the static GitHub Pages frontend and the Google Cloud backend.

## Configuration Entities

### 1. Frontend Build Configuration (GitHub Actions / Vite)
- `VITE_BASE_PATH`: String (optional, default `/`). Base URL path for static assets and router (e.g., `/loghunt/` for GitHub Pages project sites).
- `VITE_API_BASE_URL`: HTTPS URL (optional for local-first mode; required for cloud-connected mode). Base URL of the Google Cloud API Gateway (e.g., `https://api.loghunt.example.com` or Cloud Run URL).
  - **Validation**: Must be a valid `https://` URL in production builds; its origin is extracted for `Content-Security-Policy` `connect-src`.

### 2. Backend CORS Configuration (Google Cloud Run / API Gateway)
- `CORS_ALLOWED_ORIGINS`: Comma-separated list of allowed origins (e.g., `https://<user>.github.io`).
  - **Validation**: Must be explicit origins (no `*` wildcard when credentials/auth headers are used).
