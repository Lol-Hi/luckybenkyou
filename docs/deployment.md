# Production Deployment & Operations Runbook

This runbook covers initial cloud provisioning, GitHub Actions configuration, initial bootstrap, and rollback procedures for LuckyBenkyou's production stack (see [ADR 0014](adr/0014-aws-lambda-backend-hosting.md)):

- **Database:** Supabase Postgres in Singapore (`ap-southeast-1`)
- **Backend API:** AWS Lambda (`provided.al2023`, `arm64`) + Function URL in Singapore (`ap-southeast-1`)
- **Web SPA:** Vercel (`apps/web`)

All backend and database components run in **Singapore (`ap-southeast-1`)** to keep snapshot loading between Lambda and Postgres fast and keep the entire stack within permanent Always Free limits (`$0/month`).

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
   - Generate two alphanumeric/hex passwords (e.g. `openssl rand -hex 16`) so special URI characters (`@`, `:`, `/`, `#`, `?`, `%`) do not break connection string parsing.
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
   - GitHub-hosted runners and Lambda functions without VPC NAT do not use IPv6-only direct Supabase hosts (`db.<ref>.supabase.co`). Always use the **Supavisor Session Pooler** (IPv4, port **`5432`** — **not** transaction mode on port `6543`, because `backend` uses `SET LOCAL ROLE` and prepared statements).
   - In the Supabase Dashboard, click **Connect -> Connection String -> Method: Session pooler**, copy the exact pooler hostname shown for your project (`aws-0-...` / `aws-1-...` in your project's region), and substitute the role usernames in `<role>.<project_ref>` format:

   ```text
   PIPELINE_DB_URL=postgresql://luckybenkyou_pipeline.<SUPABASE_PROJECT_REF>:<STRONG_PIPELINE_PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
   BACKEND_DB_URL=postgresql://luckybenkyou_backend.<SUPABASE_PROJECT_REF>:<STRONG_BACKEND_PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
   ```

   *(Verify the exact pooler hostname shown in your project's **Connect** dialog.)*

---

## 2. AWS Lambda & GitHub OIDC Setup (`ap-southeast-1`)

You can run all commands below in **AWS CloudShell** (open the AWS Console in **Singapore `ap-southeast-1`**, or another region such as `ap-southeast-2`, and click the `>_` terminal icon in the top bar) — no local AWS CLI installation is required. Any AWS region works identically as long as the GitHub Repository Variable `AWS_REGION` matches (since `deploy-backend.yml` defaults to `ap-southeast-1`).

Set shell placeholders first:

```sh
export AWS_REGION="ap-southeast-1"
export LAMBDA_FUNCTION_NAME="luckybenkyou-api"
export GITHUB_REPO="Lol-Hi/luckybenkyou"   # Exact GitHub casing required for OIDC!
export AWS_ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
```

1. **Create the GitHub OIDC Identity Provider (one-time per AWS account):**

   ```sh
   aws iam create-open-id-connect-provider \
     --url "https://token.actions.githubusercontent.com" \
     --client-id-list "sts.amazonaws.com" || true
   ```

   *(If this AWS account already has the GitHub OIDC provider configured, the `|| true` skips creation cleanly.)*

2. **Create the least-privilege GitHub Actions deployer IAM Role:**

   GitHub repositories created after July 2026 use **Immutable OIDC Subject Claims** (`repo:<owner>@<owner-id>/<repo>@<repo-id>:...`) by default. Check your repository's exact prefix locally with:

   ```sh
   gh api repos/Lol-Hi/luckybenkyou/actions/oidc/customization/sub --jq .sub_claim_prefix
   ```

   Set `OIDC_SUB_PREFIX` in CloudShell to that output (or `repo:${GITHUB_REPO}` if `use_immutable_subject` is `false`), then create the role:

   ```sh
   export OIDC_SUB_PREFIX="repo:${GITHUB_REPO}"   # Replace with immutable prefix if enabled (e.g. repo:Lol-Hi@36950115/luckybenkyou@1500079477)

   cat > /tmp/github-trust.json <<EOF
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Principal": {
           "Federated": "arn:aws:iam::${AWS_ACCOUNT_ID}:oidc-provider/token.actions.githubusercontent.com"
         },
         "Action": "sts:AssumeRoleWithWebIdentity",
         "Condition": {
           "StringEquals": {
             "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
           },
           "StringLike": {
             "token.actions.githubusercontent.com:sub": [
               "${OIDC_SUB_PREFIX}:ref:refs/heads/main",
               "${OIDC_SUB_PREFIX}:environment:production-deploy"
             ]
           }
         }
       }
     ]
   }
   EOF

   aws iam create-role \
     --role-name luckybenkyou-github-deployer \
     --assume-role-policy-document file:///tmp/github-trust.json

   cat > /tmp/github-deploy-policy.json <<EOF
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": [
           "lambda:UpdateFunctionCode",
           "lambda:UpdateFunctionConfiguration",
           "lambda:PublishVersion",
           "lambda:UpdateAlias",
           "lambda:GetFunction",
           "lambda:GetFunctionConfiguration",
           "lambda:GetFunctionUrlConfig"
         ],
         "Resource": "arn:aws:lambda:${AWS_REGION}:${AWS_ACCOUNT_ID}:function:${LAMBDA_FUNCTION_NAME}*"
       }
     ]
   }
   EOF

   aws iam put-role-policy \
     --role-name luckybenkyou-github-deployer \
     --policy-name luckybenkyou-lambda-deploy \
     --policy-document file:///tmp/github-deploy-policy.json
   ```

3. **Create the Lambda execution role and 14-day CloudWatch log group:**

   ```sh
   cat > /tmp/lambda-trust.json <<'EOF'
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Principal": { "Service": "lambda.amazonaws.com" },
         "Action": "sts:AssumeRole"
       }
     ]
   }
   EOF

   aws iam create-role \
     --role-name luckybenkyou-api-exec \
     --assume-role-policy-document file:///tmp/lambda-trust.json

   aws iam attach-role-policy \
     --role-name luckybenkyou-api-exec \
     --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole

   aws logs create-log-group \
     --region "$AWS_REGION" \
     --log-group-name "/aws/lambda/${LAMBDA_FUNCTION_NAME}" || true

   aws logs put-retention-policy \
     --region "$AWS_REGION" \
     --log-group-name "/aws/lambda/${LAMBDA_FUNCTION_NAME}" \
     --retention-in-days 14

   sleep 10
   ```

   *(Waiting 10 seconds lets IAM propagate `luckybenkyou-api-exec` before `aws lambda create-function`.)*

4. **Create the Lambda function (`provided.al2023`, `arm64`), `live` alias, and Function URL:**

   ```sh
   printf '#!/bin/sh\necho "bootstrap placeholder"\n' > /tmp/bootstrap
   chmod +x /tmp/bootstrap
   zip -j /tmp/placeholder.zip /tmp/bootstrap

   EXEC_ROLE_ARN="arn:aws:iam::${AWS_ACCOUNT_ID}:role/luckybenkyou-api-exec"

   aws lambda create-function \
     --region "$AWS_REGION" \
     --function-name "$LAMBDA_FUNCTION_NAME" \
     --runtime provided.al2023 \
     --architectures arm64 \
     --handler bootstrap \
     --role "$EXEC_ROLE_ARN" \
     --zip-file fileb:///tmp/placeholder.zip \
     --memory-size 256 \
     --timeout 15 \
     --publish

   aws lambda wait function-active-v2 \
     --region "$AWS_REGION" \
     --function-name "$LAMBDA_FUNCTION_NAME"

   aws lambda create-alias \
     --region "$AWS_REGION" \
     --function-name "$LAMBDA_FUNCTION_NAME" \
     --name live \
     --function-version 1

   aws lambda create-function-url-config \
     --region "$AWS_REGION" \
     --function-name "$LAMBDA_FUNCTION_NAME" \
     --qualifier live \
     --auth-type NONE

   aws lambda add-permission \
     --region "$AWS_REGION" \
     --function-name "$LAMBDA_FUNCTION_NAME" \
     --qualifier live \
     --statement-id FunctionURLAllowPublicAccess \
     --action lambda:InvokeFunctionUrl \
     --principal "*" \
     --function-url-auth-type NONE

   aws lambda add-permission \
     --region "$AWS_REGION" \
     --function-name "$LAMBDA_FUNCTION_NAME" \
     --qualifier live \
     --statement-id FunctionURLInvokeAllowPublicAccess \
     --action lambda:InvokeFunction \
     --principal "*" \
     --invoked-via-function-url
   ```

   > **Important:** Do **not** configure CORS on the Lambda Function URL itself. The Go API (`backend/internal/api/middleware.go`) owns `Access-Control-Allow-Origin` and `OPTIONS` preflight headers; enabling Function URL CORS as well causes duplicate-header browser errors.

5. **Print `AWS_ROLE_ARN` and your permanent `VITE_API_BASE_URL`:**

   ```sh
   echo "AWS_ROLE_ARN=arn:aws:iam::${AWS_ACCOUNT_ID}:role/luckybenkyou-github-deployer"
   FUNC_URL="$(aws lambda get-function-url-config \
     --region "$AWS_REGION" \
     --function-name "$LAMBDA_FUNCTION_NAME" \
     --qualifier live \
     --query 'FunctionUrl' \
     --output text)"
   echo "VITE_API_BASE_URL=${FUNC_URL%/}"
   ```

   Save only the bare `arn:aws:iam::...` value (without the `AWS_ROLE_ARN=` label) for GitHub Secrets, and save `VITE_API_BASE_URL` with **no trailing slash**. Unlike Cloud Run, the Function URL is assigned immediately at creation time.

6. **Cost-Free Guardrails:**
   - **Zero-Spend Budget Alert (free):** In AWS Console -> **Billing and Cost Management -> Budgets -> Create budget -> Zero spend budget**, enter your email so AWS alerts you immediately if any charge exceeds `$0.01`.
   - **Avoid paid add-ons:** Do **not** attach the Lambda function to a VPC (avoids NAT Gateway charges), do **not** create an API Gateway, and do **not** use CloudWatch Synthetics Canaries (billed per run). If you want uptime monitoring on `GET /v1/health`, use a free external monitor (e.g., UptimeRobot free tier) — this also keeps Supabase's free tier from auto-pausing after 7 days of zero traffic.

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
   - In Vercel **Project Settings -> Environment Variables**, add `VITE_API_BASE_URL` for both **Production** and **Preview** environments pointing to your Lambda Function URL (no trailing slash).
   - Retrieve `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` from `.vercel/project.json` after running `vercel link` locally (or from Vercel Project/Team Settings), and create a `VERCEL_TOKEN` in **Vercel Account Settings -> Tokens**.

---

## 4. GitHub Environments, Secrets, and Variables

### GitHub Environments

Create these three environments under **Repository Settings -> Environments** (enable **Required reviewers** on each for production approval):

| Environment | Used By | Purpose |
|---|---|---|
| `production-db` | `.github/workflows/db-migrate.yml` | Gates `supabase db push` migrations |
| `production-data` | `.github/workflows/pipeline-refresh.yml` (`promote` job) | Gates atomic `staging -> live` dataset promotion after diff inspection |
| `production-deploy` | `.github/workflows/deploy-backend.yml`, `.github/workflows/deploy-web.yml` | Gates production AWS Lambda and Vercel deployments |

### GitHub Secrets

Configure under **Repository Settings -> Secrets and variables -> Actions -> Secrets** (note: `PIPELINE_DB_URL` must be a **Repository secret** because `pipeline-refresh.yml`'s `build-and-stage` job runs before the `production-data`-scoped `promote` job):

| Secret | Scope | Description |
|---|---|---|
| `SUPABASE_ACCESS_TOKEN` | Repo or `production-db` | Supabase personal access token for `supabase link` / `supabase db push` |
| `SUPABASE_PROJECT_REF` | Repo or `production-db` | Production Supabase project reference ID |
| `SUPABASE_DB_PASSWORD` | Repo or `production-db` | Production Supabase `postgres` database password for CLI migrations |
| `PIPELINE_DB_URL` | **Repository** | Supavisor session pooler URI (port `5432`) for the `pipeline_writer`-inheriting login role |
| `BACKEND_DB_URL` | Repo or `production-deploy` | Supavisor session pooler URI (port `5432`) for the `backend_reader`-inheriting login role |
| `AWS_ROLE_ARN` | Repo or `production-deploy` | IAM deployer role ARN (`arn:aws:iam::<account>:role/luckybenkyou-github-deployer`) |
| `VERCEL_TOKEN` | Repo or `production-deploy` | Vercel API token for `vercel pull` / `build` / `deploy` |
| `VERCEL_ORG_ID` | Repo or `production-deploy` | Vercel organization / team ID |
| `VERCEL_PROJECT_ID` | Repo or `production-deploy` | Vercel project ID for `apps/web` |

### GitHub Repository Variables

Configure under **Repository Settings -> Secrets and variables -> Actions -> Variables**:

| Variable | Example / Default | Description |
|---|---|---|
| `AWS_REGION` | `ap-southeast-1` | AWS region hosting the Lambda function |
| `LAMBDA_FUNCTION_NAME` | `luckybenkyou-api` | AWS Lambda function name |
| `CORS_ALLOWED_ORIGINS` | `https://luckybenkyou.vercel.app` | Comma-separated allowed browser origins passed to the Go API |
| `VITE_API_BASE_URL` | `https://<id>.lambda-url.ap-southeast-1.on.aws` | Public Lambda Function URL (no trailing slash) baked into the Vite bundle |
| `ENABLE_AUTO_DEPLOY` | `true` (leave unset until bootstrapped) | Set to `'true'` to enable automatic `push` to `main` deploys in `db-migrate.yml`, `deploy-backend.yml`, and `deploy-web.yml` |

---

## 5. Initial Bootstrap Sequence

Leave `ENABLE_AUTO_DEPLOY` unset until all steps below succeed. Run each workflow manually via **Actions -> \<Workflow\> -> Run workflow** (`workflow_dispatch`). *(Note: if you merge a workflow fix PR to `main`, always trigger a **fresh** `Run workflow` — GitHub's **Re-run** button replays the old commit SHA.)*

1. **Provision accounts & GitHub config:** Complete Sections 1–4 (except creating Postgres login roles and setting `CORS_ALLOWED_ORIGINS`, which depend on step 2 and step 6). `VITE_API_BASE_URL` is already known from Section 2.5.
2. **Run `DB Migrate` (`db-migrate.yml`):** Applies `supabase/migrations/` to production, creating the `content` schema, tables, functions, and `NOLOGIN` roles `backend_reader` and `pipeline_writer`.
3. **Create Postgres login roles:** Run the `CREATE ROLE` + `GRANT` SQL in Section 1.3 via the Supabase SQL Editor, then store `PIPELINE_DB_URL` and `BACKEND_DB_URL` in GitHub Secrets.
4. **Run `Monthly Data Pipeline Refresh` (`pipeline-refresh.yml`):** Trigger with `levels=N5` (or desired levels). Inspect the staging diff summary, then approve the `production-data` environment gate so `promote` marks the first `live` dataset.
   - *Important:* `deploy-backend.yml` checks `GET /v1/health`, which returns HTTP `503` until a `live` dataset exists in `content.dataset_versions`.
5. **Run `Deploy Backend` (`deploy-backend.yml`):** Cross-compiles `cmd/lambda` (`arm64`), uploads `function.zip`, publishes a new Lambda version, updates the `live` alias, and verifies `GET /v1/health` returns HTTP `200`.
6. **Run `Deploy Web` (`deploy-web.yml`) & wire CORS:**
   - Run `deploy-web.yml` (`workflow_dispatch`) to deploy `apps/web` to Vercel production.
   - Set `CORS_ALLOWED_ORIGINS` in GitHub Repository Variables to your Vercel production domain (e.g. `https://luckybenkyou.vercel.app`), then re-run `deploy-backend.yml` once so Lambda picks it up. *(Until `CORS_ALLOWED_ORIGINS` is set and `Deploy Backend` is re-run, browsers on the Vercel app will fail to load `/v1/meta` due to CORS.)*
7. **Enable automatic deploys:** Set GitHub Repository Variable `ENABLE_AUTO_DEPLOY` to `true`.

---

## 6. Rollback Procedures

### Backend (AWS Lambda Alias Rollback)

List published versions and shift the `live` alias back to the previous healthy version in one command:

```sh
aws lambda list-versions-by-function \
  --region "${AWS_REGION:-ap-southeast-1}" \
  --function-name "${LAMBDA_FUNCTION_NAME:-luckybenkyou-api}" \
  --query 'Versions[].{Version:Version,Modified:LastModified,Description:Description}' \
  --output table

aws lambda update-alias \
  --region "${AWS_REGION:-ap-southeast-1}" \
  --function-name "${LAMBDA_FUNCTION_NAME:-luckybenkyou-api}" \
  --name live \
  --function-version "<PREVIOUS_HEALTHY_VERSION>"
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

3. Warm Lambda instances refresh lazily on the first request after `RELOAD_INTERVAL` (default `30s`) and swap their in-memory snapshot automatically without redeploying. Verify via `GET /v1/health` (`dataset_version` matches `<PREVIOUS_VERSION_ID>`).

### Web (Vercel Instant Rollback)

- **Via Vercel Dashboard:** Open **Project -> Deployments**, locate the previous healthy **Production** deployment, open its `...` menu, and select **Instant Rollback**.
- **Via Vercel CLI:**

  ```sh
  vercel rollback --token="$VERCEL_TOKEN"
  ```
