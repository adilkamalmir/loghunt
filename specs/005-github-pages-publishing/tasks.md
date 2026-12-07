---

description: "Task list for GitHub Pages Publishing & Cloud Backend Separation"
---

# Tasks: GitHub Pages Publishing & Cloud Backend Separation

**Input**: Design documents from `/specs/005-github-pages-publishing/`  
**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/deployment-contract.md`, `quickstart.md`

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Ensure GitHub Actions workflow directory and baseline build/test checks are ready.

- [X] T001 Create `.github/workflows/` directory for GitHub Pages deployment automation
- [X] T002 Verify baseline frontend build and typecheck pass via `package.json` scripts (`npm run typecheck && npm run build`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core build configuration needed before publishing or connecting to the cloud backend.

- [X] T003 Update `vite.config.ts` to read `Frontend Build Configuration.VITE_BASE_PATH` (per `data-model.md`, defaulting to `/`) and set Vite `base` accordingly

**Checkpoint**: Foundation ready — user story implementation can now begin.

---

## Phase 3: User Story 1 - Publish Static Frontend to GitHub Pages (Priority: P1) 🎯 MVP

**Goal**: Automatically build and publish the static frontend to GitHub Pages on pushes to `main`, with working subpath assets and SPA deep-link fallback.

**Independent Test**: Run `VITE_BASE_PATH=/loghunt/ npm run build` and verify `dist/index.html` and `dist/404.html` exist with `/loghunt/assets/...` paths; trigger `.github/workflows/deploy-pages.yml` on GitHub.

### Implementation for User Story 1

- [X] T004 [US1] Add a Vite build plugin in `vite.config.ts` to emit `dist/404.html` (copy of `dist/index.html`) for GitHub Pages SPA route fallback per `contracts/deployment-contract.md`
- [X] T005 [US1] Create `.github/workflows/deploy-pages.yml` to build `dist/` with `Frontend Build Configuration.VITE_BASE_PATH` and `Frontend Build Configuration.VITE_API_BASE_URL` (per `data-model.md`) and deploy using `actions/upload-pages-artifact` and `actions/deploy-pages`

**Checkpoint**: User Story 1 is independently testable — static frontend builds for subpath hosting and deploys to GitHub Pages.

---

## Phase 4: User Story 2 - Connect Published Frontend to Cloud Backend (Priority: P2)

**Goal**: Allow the GitHub Pages frontend to communicate securely with the Google Cloud backend via configurable API URL, dynamic CSP `connect-src`, and explicit backend CORS allow-listing.

**Independent Test**: Build with `VITE_API_BASE_URL=https://api.example.run.app npm run build` and verify `dist/index.html` CSP `connect-src` includes `https://api.example.run.app`; verify `services/api-gateway` returns `Access-Control-Allow-Origin` for origins listed in `CORS_ALLOWED_ORIGINS`.

### Implementation for User Story 2

- [X] T006 [US2] Update `productionCspPlugin` in `vite.config.ts` to validate `Frontend Build Configuration.VITE_API_BASE_URL` (per `data-model.md`) and append its origin to `PRODUCTION_CSP` `connect-src`
- [X] T007 [P] [US2] Verify/update frontend API client configuration in `src/` so all backend requests use `import.meta.env.VITE_API_BASE_URL` without hardcoded environment URLs
- [X] T008 [P] [US2] Update CORS handling in `services/api-gateway/` to allow origins configured via `Backend CORS Configuration.CORS_ALLOWED_ORIGINS` (per `data-model.md` and `contracts/deployment-contract.md`)

**Checkpoint**: User Stories 1 and 2 work together — published GitHub Pages frontend can securely call the Google Cloud backend.

---

## Phase 5: User Story 3 - Clear Repository Separation Between Frontend and Backend (Priority: P3)

**Goal**: Ensure `dist/` excludes all backend/infra files and document the frontend/backend split and rollout steps clearly.

**Independent Test**: Inspect `dist/` after `npm run build` to confirm zero `services/` or `infra/` files; follow `README.md` instructions for local dev, GitHub Pages publishing, and GCloud backend deployment.

### Implementation for User Story 3

- [X] T009 [P] [US3] Update `README.md` to document the repository separation (GitHub Pages static frontend vs. Google Cloud `services/` and `infra/`), required GitHub repository variables (`VITE_BASE_PATH`, `VITE_API_BASE_URL`), and Cloud Run `CORS_ALLOWED_ORIGINS` setup
- [X] T010 [US3] Verify `dist/` output after `npm run build` contains only client-side static assets and excludes `services/`, `infra/`, and `.env*` files

**Checkpoint**: All user stories are complete and independently verifiable.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final validation across all stories.

- [X] T011 Run `npm run typecheck`, `npm test`, and `specs/005-github-pages-publishing/quickstart.md` local build & preview validation

---

## Dependencies & Execution Order

- **Setup (Phase 1)** → **Foundational (Phase 2)** → **US1 (Phase 3)**, **US2 (Phase 4)**, **US3 (Phase 5)** → **Polish (Phase 6)**
- US1, US2, and US3 can be worked in parallel after Phase 2, though US1 (`deploy-pages.yml`) is the MVP.
- Within US2: `T006`, `T007`, and `T008` touch different files (`vite.config.ts`, `src/`, `services/api-gateway/`) and can run in parallel.

## Implementation Strategy

1. **MVP (Phase 1–3)**: Complete `T001`–`T005` to get automated GitHub Pages publishing working.
2. **Cloud Connectivity (Phase 4)**: Complete `T006`–`T008` to connect the published frontend to Google Cloud.
3. **Documentation & Verification (Phase 5–6)**: Complete `T009`–`T011` and run `quickstart.md` validation before rollout.

---

## Phase 7: Convergence

- [X] T012 Update `.github/workflows/deploy-pages.yml` to default `VITE_BASE_PATH` to `/` for `https://loghunt.github.io` per FR-003 (partial)
- [X] T013 [P] Update `services/api-gateway/src/app.ts` and `README.md` to reference `https://loghunt.github.io` as the published GitHub Pages origin per FR-005 and FR-007 (partial)

---

## Phase 8: Convergence

- [X] T014 Prefix all `/api/v1/...` requests in `src/storage/authClient.ts` and `src/storage/cloudApiStore.ts` with `import.meta.env.VITE_API_BASE_URL` (defaulting to `''` for local/same-origin) per FR-004 and US2/AC1 (missing)
- [X] T015 Set `VITE_API_BASE_URL=https://34.8.100.239.nip.io` in GitHub Actions Variables via `gh variable set` and re-deploy GitHub Pages per FR-004 (missing)

---

## Phase 9: Convergence

- [X] T016 Redeploy Cloud Run service `loghunt-git` (`europe-west1`) from `main` so `CORS_ALLOWED_ORIGINS` multi-origin support is live and `https://adilkamalmir.github.io` passes CORS preflight per FR-005 and US2/AC2 (partial)
