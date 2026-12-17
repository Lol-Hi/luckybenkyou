# 0013: Hosting and Deployment Architecture

- **Status:** Superseded by [ADR 0014](0014-aws-lambda-backend-hosting.md)
- **Date:** 2026-12-17

## Context

LuckyBenkyou consists of four deployed or operational components:

1. **Database (`supabase/`):** Versioned `content` schema (and future `app` user tables) on Postgres 17.
2. **Data Pipeline (`data-pipeline/`):** Monthly and manual batch loader that writes `staging` datasets and atomically promotes them to `live`.
3. **Quiz API Backend (`backend/`):** Stateless Go HTTP server (`backend/Dockerfile`) that loads the active `live` `content` snapshot into memory at startup and polls for new dataset versions.
4. **Web Client (`apps/web/`):** Static Vite + React 19 SPA consuming the Go REST API.

We need a low-cost, low-operations production hosting architecture with minimal network latency between the API and database, keyless CI/CD authentication where supported, and safe defaults so repository pushes do not fail CI/CD before cloud accounts and secrets are provisioned.

## Decision

1. **Database — Supabase Postgres (`ap-southeast-1`, Singapore):**
   - Host the production Postgres database on Supabase in `ap-southeast-1`.
   - Exclude the `content` schema from PostgREST exposed schemas (`supabase/config.toml` and production Supabase API settings) so internal grammar and vocabulary tables are never exposed via Supabase's auto-generated REST API.
   - Create dedicated login roles inheriting the migration-managed `NOLOGIN` roles (`pipeline_writer` and `backend_reader`).
   - Connect GitHub Actions and Cloud Run through the **Supavisor session pooler (port 5432, IPv4)** rather than the IPv6-only direct host, avoiding IPv6 connectivity issues on GitHub-hosted runners and serverless containers.

2. **Backend — Google Cloud Run (`asia-southeast1`, Singapore):**
   - Deploy `backend/Dockerfile` to Google Cloud Run in `asia-southeast1`, co-located in Singapore with the Supabase `ap-southeast-1` database to minimize snapshot load latency and cross-region egress.
   - Configure `min-instances=0` (scales to zero when idle) and `max-instances=3`, listening on port `8080`, with `DB_ROLE=backend_reader`, `CORS_ALLOWED_ORIGINS`, and `BACKEND_DB_URL`.
   - Verify deployments against `GET /v1/health`, which returns HTTP 200 only once a `live` dataset snapshot is loaded.
   - Authenticate GitHub Actions using **Workload Identity Federation (WIF)** keyless OIDC (`permissions: id-token: write`) with `google-github-actions/auth@v2` and push container images to Artifact Registry (`asia-southeast1-docker.pkg.dev`).

3. **Web — Vercel (`apps/web`):**
   - Deploy `apps/web` as a static Vite SPA on Vercel with the Vercel project Root Directory set to `apps/web` (with monorepo source files outside the root directory included so `@luckybenkyou/api-client` and `@luckybenkyou/quiz-core` build cleanly).
   - Point `VITE_API_BASE_URL` to the Cloud Run service URL and enable automatic GitHub PR preview deployments via Vercel's Git integration, alongside production deploys in `.github/workflows/deploy-web.yml`.

4. **Safe Auto-Deploy Guard (`ENABLE_AUTO_DEPLOY`):**
   - Guard automatic `push` to `main` triggers in `.github/workflows/db-migrate.yml`, `.github/workflows/deploy-backend.yml`, and `.github/workflows/deploy-web.yml` behind `github.event_name == 'workflow_dispatch' || vars.ENABLE_AUTO_DEPLOY == 'true'`, and gate jobs with GitHub Environments (`production-db`, `production-data`, `production-deploy`).
   - This keeps `main` pushes green before cloud credentials are configured while allowing manual bootstrap via `workflow_dispatch`.

## Consequences

- **Low latency and low idle cost:** Co-locating Supabase (`ap-southeast-1`) and Cloud Run (`asia-southeast1`) keeps database snapshot loads fast in Southeast Asia, while Cloud Run `min-instances=0` and static hosting on Vercel keep idle compute costs near zero (at the cost of occasional cold starts when Cloud Run scales from zero).
- **No long-lived GCP keys in GitHub:** WIF keyless OIDC eliminates exported service-account JSON keys.
- **Ordered bootstrap dependency:** Because `GET /v1/health` returns HTTP 503 until a `live` dataset exists in `content.dataset_versions`, initial environment bootstrap must run in order: `db-migrate.yml` -> `pipeline-refresh.yml` -> `deploy-backend.yml` -> `deploy-web.yml`.
