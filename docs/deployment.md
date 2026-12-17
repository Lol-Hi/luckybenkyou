# Production Deployment & Operations Runbook

This runbook covers initial cloud provisioning, GitHub Actions configuration, initial bootstrap, and rollback procedures for LuckyBenkyou's production stack (see [ADR 0013](adr/0013-hosting-and-deployment.md)):

- **Database:** Supabase Postgres in Singapore (`ap-southeast-1`)
- **Backend API:** Google Cloud Run in Singapore (`asia-southeast1`)
- **Web SPA:** Vercel (`apps/web`)

All three hosting regions are co-located (`ap-southeast-1` / `asia-southeast1`) to keep snapshot loading between Cloud Run and Postgres fast and minimize cross-region egress.

---

## 1. Supabase Setup (`ap-southeast-1`)

1. **Create the project** in the Supabase Dashboard under the **Singapore (`ap-southeast-1`)** region. Record:
   - Project Reference (`SUPABASE_PROJECT_REF`)
   - Database password (`SUPABASE_DB_PASSWORD`)
   - Personal Access Token (`SUPABASE_ACCESS_TOKEN`, from **Account -> Access Tokens**)

2. **Exclude `content` from the Data API (PostgREST):**
   - In the Supabase Dashboard, navigate to **Project Settings -> Data API** (API Settings).
   - Under **Exposed schemas**, ensure only `public` is listed and **`content` is NOT included**.
   - This mirrors `supabase/config.toml` (`[api].schemas = ["public"]`) so internal dataset tables are never exposed over Supabase's auto-generated REST endpoints.

3. **Create least-privilege login roles** (run **after** the initial `db-migrate.yml` bootstrap creates the `NOLOGIN` roles `pipeline_writer` and `backend_reader`):
   - Open the Supabase **SQL Editor** and run:

   ```sql
   CREATE ROLE luckybenkyou_pipeline WITH LOGIN PASSWORD '<STRONG_PIPELINE_PASSWORD>';
   GRANT pipeline_writer TO luckybenkyou_pipeline;

   CREATE ROLE luckybenkyou_backend WITH LOGIN PASSWORD '<STRONG_BACKEND_PASSWORD>';
   GRANT backend_reader TO luckybenkyou_backend;
   ```

   - `backend` sets `DB_ROLE=backend_reader`, which issues `SET LOCAL ROLE backend_reader` inside read-only transactions.
   - `data-pipeline` connects directly and relies on role inheritance from `pipeline_writer`.

4. **Obtain Supavisor session pooler connection strings (port `5432`, IPv4):**
   - GitHub-hosted runners and default serverless containers do not support IPv6-only direct Supabase hosts (`db.<ref>.supabase.co`). Always use the **Supavisor Session Pooler** (IPv4, port **`5432`** — **not** transaction mode on port `6543`, because `data-pipeline` uses `COPY` and `backend` uses `SET LOCAL ROLE` and prepared statements).
   - In the Supabase Dashboard, click **Connect -> Connection String -> Method: Session pooler** and substitute the role usernames in `<role>.<project_ref>` format:

   ```text
   PIPELINE_DB_URL=postgresql://luckybenkyou_pipeline.<SUPABASE_PROJECT_REF>:<STRONG_PIPELINE_PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
   BACKEND_DB_URL=postgresql://luckybenkyou_backend.<SUPABASE_PROJECT_REF>:<STRONG_BACKEND_PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
   ```

   *(Verify the exact pooler hostname shown in your project's **Connect** dialog.)*

---

## 2. Google Cloud Platform Setup (`asia-southeast1`)

Set shell placeholders before running the provisioning commands below:

```sh
export GCP_PROJECT_ID="<your-gcp-project-id>"
export GCP_REGION="asia-southeast1"
export CLOUD_RUN_SERVICE="luckybenkyou-api"
export GITHUB_REPO="<owner>/luckybenkyou"
```

1. **Enable required APIs:**

   ```sh
   gcloud services enable \
     run.googleapis.com \
     artifactregistry.googleapis.com \
     iamcredentials.googleapis.com \
     monitoring.googleapis.com \
     --project="$GCP_PROJECT_ID"
   ```

2. **Create the Artifact Registry Docker repository:**

   ```sh
   gcloud artifacts repositories create luckybenkyou \
     --repository-format=docker \
     --location="$GCP_REGION" \
     --description="LuckyBenkyou backend container images" \
     --project="$GCP_PROJECT_ID"
   ```

   Images are pushed to `asia-southeast1-docker.pkg.dev/<GCP_PROJECT_ID>/luckybenkyou/<CLOUD_RUN_SERVICE>:<sha>`.

3. **Create the deployment Service Account and grant IAM roles:**

   ```sh
   gcloud iam service-accounts create luckybenkyou-deployer \
     --display-name="LuckyBenkyou GitHub Actions Deployer" \
     --project="$GCP_PROJECT_ID"

   export SA_EMAIL="luckybenkyou-deployer@${GCP_PROJECT_ID}.iam.gserviceaccount.com"

   for role in \
     roles/run.admin \
     roles/artifactregistry.writer \
     roles/iam.serviceAccountUser
   do
     gcloud projects add-iam-policy-binding "$GCP_PROJECT_ID" \
       --member="serviceAccount:${SA_EMAIL}" \
       --role="$role"
   done
   ```

4. **Configure Workload Identity Federation (WIF) for keyless GitHub OIDC:**

   ```sh
   export GCP_PROJECT_NUMBER="$(gcloud projects describe "$GCP_PROJECT_ID" --format='value(projectNumber)')"

   gcloud iam workload-identity-pools create github-actions \
     --location="global" \
     --display-name="GitHub Actions Pool" \
     --project="$GCP_PROJECT_ID"

   gcloud iam workload-identity-pools providers create-oidc github \
     --location="global" \
     --workload-identity-pool="github-actions" \
     --display-name="GitHub OIDC Provider" \
     --issuer-uri="https://token.actions.githubusercontent.com" \
     --attribute-mapping="google.subject=assertion.sub,attribute.actor=assertion.actor,attribute.repository=assertion.repository" \
     --attribute-condition="assertion.repository=='${GITHUB_REPO}'" \
     --project="$GCP_PROJECT_ID"

   gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" \
     --role="roles/iam.workloadIdentityUser" \
     --member="principalSet://iam.googleapis.com/projects/${GCP_PROJECT_NUMBER}/locations/global/workloadIdentityPools/github-actions/attribute.repository/${GITHUB_REPO}" \
     --project="$GCP_PROJECT_ID"
   ```

   Record the full provider resource name for `GCP_WORKLOAD_IDENTITY_PROVIDER`:

   ```sh
   gcloud iam workload-identity-pools providers describe github \
     --location="global" \
     --workload-identity-pool="github-actions" \
     --format="value(name)" \
     --project="$GCP_PROJECT_ID"
   ```

5. **Cloud Run Service Configuration:**
   `.github/workflows/deploy-backend.yml` creates and updates `luckybenkyou-api` in `asia-southeast1` from `backend/Dockerfile` with:
   - `--allow-unauthenticated` (public REST API consumed by browsers/mobile)
   - `--port=8080`
   - `--min-instances=0` (scales to zero when idle)
   - `--max-instances=3`
   - `DB_ROLE=backend_reader`
   - `CORS_ALLOWED_ORIGINS` (from GitHub Repository Variable)
   - `BACKEND_DB_URL` (from GitHub Secret; alternatively, store in GCP Secret Manager and bind via `secrets:` in `deploy-cloudrun@v2` if you prefer GCP-managed secret rotation)

   Note: `google-github-actions/deploy-cloudrun@v2` parses `env_vars` with commas as delimiters unless escaped. If `CORS_ALLOWED_ORIGINS` contains multiple origins, escape commas as `\,` in the variable value or configure a single canonical origin.

6. **Cloud Monitoring Uptime Check (`GET /v1/health`):**
   - In Cloud Console -> **Monitoring -> Uptime Checks -> Create Uptime Check**:
     - **Protocol:** HTTPS
     - **Resource Type:** URL
     - **Hostname:** `<cloud-run-service-host>` (from the Cloud Run service URL)
     - **Path:** `/v1/health`
     - **Check Frequency:** `5 minutes` (or `15 minutes` to minimize cold-start invocations when `min-instances=0`)
     - **Response Validation:** HTTP `200` (optional JSON body check for `"status":"ok"`).

---

## 3. Vercel Setup (`apps/web`)

1. **Create / link the Vercel project:**
   - Import the GitHub repository in Vercel and set **Root Directory** to `apps/web`.
   - Ensure **Include source files outside of the Root Directory in the Build Step** is enabled in **Project Settings -> General -> Root Directory** so workspace dependencies (`packages/api-client`, `packages/quiz-core`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`) are included.
   - Automatic **GitHub PR Preview Deployments** are enabled by default when connected to GitHub.

2. **How `apps/web/vercel.json` works in this pnpm monorepo:**
   - `installCommand`: `"pnpm install --frozen-lockfile"` — installs the workspace dependencies from `pnpm-lock.yaml`.
   - `buildCommand`: `"pnpm --filter @luckybenkyou/web build"` — runs `tsc --noEmit && vite build` targeting `@luckybenkyou/web` (works whether invoked from repo root by `vercel build` or inside `apps/web`).
   - `outputDirectory`: `"dist"` — resolves relative to the Vercel **Root Directory** (`apps/web`), publishing `apps/web/dist`.
   - `rewrites`: routes `/(.*)` to `/index.html` for client-side SPA paths.
   - `headers`: sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `X-Frame-Options: DENY`.

3. **Environment variables & credentials:**
   - In Vercel **Project Settings -> Environment Variables**, add `VITE_API_BASE_URL` for both **Production** and **Preview** environments pointing to your Cloud Run HTTPS URL (required for Vercel's automatic PR preview builds).
   - Retrieve `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` from `.vercel/project.json` after running `vercel link` locally (or from Vercel Project/Team Settings), and create a `VERCEL_TOKEN` in **Vercel Account Settings -> Tokens**.

---

## 4. GitHub Environments, Secrets, and Variables

### GitHub Environments

Create these three environments under **Repository Settings -> Environments** (enable **Required reviewers** on each for production approval):

| Environment | Used By | Purpose |
|---|---|---|
| `production-db` | `.github/workflows/db-migrate.yml` | Gates `supabase db push` migrations |
| `production-data` | `.github/workflows/pipeline-refresh.yml` (`promote` job) | Gates atomic `staging -> live` dataset promotion after diff inspection |
| `production-deploy` | `.github/workflows/deploy-backend.yml`, `.github/workflows/deploy-web.yml` | Gates production Cloud Run and Vercel deployments |

### GitHub Secrets

Configure under **Repository Settings -> Secrets and variables -> Actions -> Secrets** (note: `PIPELINE_DB_URL` must be a **Repository secret** because `pipeline-refresh.yml`'s `build-and-stage` job runs before the `production-data`-scoped `promote` job):

| Secret | Scope | Description |
|---|---|---|
| `SUPABASE_ACCESS_TOKEN` | Repo or `production-db` | Supabase personal access token for `supabase link` / `supabase db push` |
| `SUPABASE_PROJECT_REF` | Repo or `production-db` | Production Supabase project reference ID |
| `SUPABASE_DB_PASSWORD` | Repo or `production-db` | Production Supabase `postgres` database password for CLI migrations |
| `PIPELINE_DB_URL` | **Repository** | Supavisor session pooler URI (port `5432`) for the `pipeline_writer`-inheriting login role |
| `BACKEND_DB_URL` | Repo or `production-deploy` | Supavisor session pooler URI (port `5432`) for the `backend_reader`-inheriting login role |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | Repo or `production-deploy` | Full WIF provider resource name (`projects/<num>/locations/global/workloadIdentityPools/github-actions/providers/github`) |
| `GCP_SERVICE_ACCOUNT` | Repo or `production-deploy` | Deployer service account email (`luckybenkyou-deployer@<project>.iam.gserviceaccount.com`) |
| `VERCEL_TOKEN` | Repo or `production-deploy` | Vercel API token for `vercel pull` / `build` / `deploy` |
| `VERCEL_ORG_ID` | Repo or `production-deploy` | Vercel organization / team ID |
| `VERCEL_PROJECT_ID` | Repo or `production-deploy` | Vercel project ID for `apps/web` |

### GitHub Repository Variables

Configure under **Repository Settings -> Secrets and variables -> Actions -> Variables**:

| Variable | Example / Default | Description |
|---|---|---|
| `GCP_PROJECT_ID` | `luckybenkyou-prod` | GCP project hosting Artifact Registry and Cloud Run |
| `GCP_REGION` | `asia-southeast1` | GCP region for Artifact Registry and Cloud Run |
| `CLOUD_RUN_SERVICE` | `luckybenkyou-api` | Cloud Run service name |
| `CORS_ALLOWED_ORIGINS` | `https://luckybenkyou.vercel.app` | Allowed browser origins passed to the Go API |
| `VITE_API_BASE_URL` | `https://luckybenkyou-api-<hash>-as.a.run.app` | Public Cloud Run API URL baked into the Vite bundle |
| `ENABLE_AUTO_DEPLOY` | `true` (leave unset until bootstrapped) | Set to `'true'` to enable automatic `push` to `main` deploys in `db-migrate.yml`, `deploy-backend.yml`, and `deploy-web.yml` |

---

## 5. Initial Bootstrap Sequence

Leave `ENABLE_AUTO_DEPLOY` unset until all steps below succeed. Run each workflow manually via **Actions -> \<Workflow\> -> Run workflow** (`workflow_dispatch`):

1. **Provision accounts & GitHub config:** Complete Sections 1–4 (except creating Postgres login roles and setting `VITE_API_BASE_URL` / `CORS_ALLOWED_ORIGINS`, which depend on step 2 and step 5).
2. **Run `DB Migrate` (`db-migrate.yml`):** Applies `supabase/migrations/` to production, creating the `content` schema, tables, functions, and `NOLOGIN` roles `backend_reader` and `pipeline_writer`.
3. **Create Postgres login roles:** Run the `CREATE ROLE` + `GRANT` SQL in Section 1.3 via the Supabase SQL Editor, then store `PIPELINE_DB_URL` and `BACKEND_DB_URL` in GitHub Secrets.
4. **Run `Monthly Data Pipeline Refresh` (`pipeline-refresh.yml`):** Trigger with `levels=N5` (or desired levels). Inspect the staging diff summary, then approve the `production-data` environment gate so `promote` marks the first `live` dataset.
   - *Important:* `deploy-backend.yml` checks `GET /v1/health`, which returns HTTP `503` until a `live` dataset exists in `content.dataset_versions`.
5. **Run `Deploy Backend` (`deploy-backend.yml`):** Builds `backend/Dockerfile`, pushes to Artifact Registry, deploys to Cloud Run (`asia-southeast1`), and verifies `GET /v1/health` returns HTTP `200`. Note the resulting Cloud Run URL.
6. **Wire frontend/backend URLs:**
   - Set `VITE_API_BASE_URL` in GitHub Repository Variables and Vercel Environment Variables to the Cloud Run URL.
   - Set `CORS_ALLOWED_ORIGINS` in GitHub Repository Variables to your Vercel production domain (and re-run `deploy-backend.yml` once after your Vercel URL is known).
7. **Run `Deploy Web` (`deploy-web.yml`):** Pulls Vercel config, runs `vercel build --prod`, and deploys `apps/web` to Vercel production.
8. **Enable automatic deploys:** Set GitHub Repository Variable `ENABLE_AUTO_DEPLOY` to `true`.

---

## 6. Rollback Procedures

### Backend (Cloud Run Revision Rollback)

List recent revisions and shift 100% of traffic back to the last healthy revision:

```sh
gcloud run revisions list \
  --service="$CLOUD_RUN_SERVICE" \
  --region="$GCP_REGION" \
  --project="$GCP_PROJECT_ID"

gcloud run services update-traffic "$CLOUD_RUN_SERVICE" \
  --region="$GCP_REGION" \
  --project="$GCP_PROJECT_ID" \
  --to-revisions="<PREVIOUS_HEALTHY_REVISION>=100"
```

### Dataset (Re-promoting a Retired Version)

Retired datasets remain in `content.dataset_versions` unless explicitly pruned by `content.prune_retired_versions`. To roll back to a previous version (replace `<PREVIOUS_VERSION_ID>`):

1. Inspect recent versions in the Supabase SQL Editor (connected as `postgres` or a `pipeline_writer` member):

   ```sql
   SELECT id, status, openjlpt_ref, created_at, promoted_at
   FROM content.dataset_versions
   ORDER BY created_at DESC
   LIMIT 10;
   ```

2. Move the target retired version back to `staging` and atomically promote it inside a single transaction:

   ```sql
   BEGIN;
   UPDATE content.dataset_versions
   SET status = 'staging'
   WHERE id = '<PREVIOUS_VERSION_ID>' AND status = 'retired';

   SELECT content.promote_dataset_version('<PREVIOUS_VERSION_ID>');
   COMMIT;
   ```

3. The Go backend polls `content.dataset_versions` every `RELOAD_INTERVAL` (default `30s`) and swaps its in-memory snapshot automatically without restarting Cloud Run. Verify via `GET /v1/health` (`dataset_version` matches `<PREVIOUS_VERSION_ID>`).

### Web (Vercel Instant Rollback)

- **Via Vercel Dashboard:** Open **Project -> Deployments**, locate the previous healthy **Production** deployment, open its `...` menu, and select **Instant Rollback**.
- **Via Vercel CLI:**

  ```sh
  vercel rollback --token="$VERCEL_TOKEN"
  ```
