# Production Deployment & Operations Runbook

This runbook walks through provisioning and bootstrapping LuckyBenkyou's production stack **in strict chronological order** — so every secret, URL, and workflow run happens right when its dependencies are ready (see [ADR 0014](adr/0014-aws-lambda-backend-hosting.md)).

## Architecture & Setup Overview

- **Database:** Supabase Postgres (`ap-southeast-1` Singapore or `ap-southeast-2` Sydney)
- **Backend API:** AWS Lambda (`provided.al2023`, `arm64`) + Lambda Function URL
- **Web SPA:** Vercel (`apps/web`)
- **Cost target:** `$0/month` under permanent Always Free limits

### Setup Roadmap

1. **Stage 1 — GitHub Environments:** Create the 3 manual approval gates (`production-db`, `production-data`, `production-deploy`).
2. **Stage 2 — Supabase + DB Migrations:** Create the database, lock down PostgREST, run `DB Migrate`, create login roles, and save pooler URIs in GitHub.
3. **Stage 3 — First Live Dataset:** Run `Monthly Data Pipeline Refresh` and promote your first `live` dataset (required before the backend health check can pass).
4. **Stage 4 — AWS Lambda + Backend Deploy:** Provision OIDC + Lambda + Function URL in AWS CloudShell, save `AWS_ROLE_ARN` / `VITE_API_BASE_URL`, and run `Deploy Backend`.
5. **Stage 5 — Vercel + Web Deploy + CORS:** Import `apps/web` in Vercel, run `Deploy Web`, wire `CORS_ALLOWED_ORIGINS`, and re-run `Deploy Backend` once.
6. **Stage 6 — Enable Auto-Deploy:** Turn on `ENABLE_AUTO_DEPLOY=true` once everything works end-to-end.

> **Two GitHub Actions rules before you start:**
> - Leave `ENABLE_AUTO_DEPLOY` **unset** until Stage 6 so pushes to `main` don't trigger incomplete deploys.
> - If you merge a workflow fix PR to `main`, always trigger a **fresh** run via **Actions -> \<Workflow\> -> Run workflow** (`workflow_dispatch`). Clicking GitHub's **Re-run** button replays the old commit SHA.

---

## Stage 1 — Create GitHub Approval Environments

In GitHub (`Lol-Hi/luckybenkyou`), go to **Settings -> Environments -> New environment** and create these three environments with **Required reviewers** enabled (add yourself as a reviewer on each):

| Environment | Gates Workflow | Purpose |
|---|---|---|
| `production-db` | `.github/workflows/db-migrate.yml` | Approves `supabase db push --remote --yes` |
| `production-data` | `.github/workflows/pipeline-refresh.yml` (`promote` job) | Approves `staging -> live` dataset promotion after diff inspection |
| `production-deploy` | `.github/workflows/deploy-backend.yml`, `.github/workflows/deploy-web.yml` | Approves production AWS Lambda and Vercel deploys |

---

## Stage 2 — Provision Supabase & Run Database Migrations

### 2.1 Create the Supabase project & collect credentials

1. Sign in at [supabase.com/dashboard](https://supabase.com/dashboard) and click **New project**.
2. Choose **Singapore (`ap-southeast-1`)** (or **Sydney (`ap-southeast-2`)** if co-locating with Lambda in Sydney), choose a strong database password, and wait ~2 minutes for provisioning.
3. Record these three values:
   - **`SUPABASE_PROJECT_REF`:** In your project, go to **Project Settings -> General -> Project ID** (or copy the 20-character ID from the dashboard URL `https://supabase.com/dashboard/project/<SUPABASE_PROJECT_REF>`).
   - **`SUPABASE_DB_PASSWORD`:** The database password you just set when creating the project.
   - **`SUPABASE_ACCESS_TOKEN`:** Click your top-right avatar -> **Account Preferences -> Access Tokens -> Generate new token**.

### 2.2 Exclude `content` from the Data API (PostgREST)

1. In your Supabase project, go to **Project Settings -> Data API** (API Settings).
2. Under **Exposed schemas**, ensure only `public` is listed and **`content` is NOT included**.
3. This mirrors `supabase/config.toml` (`[api].schemas = ["public"]`) so internal grammar and vocabulary tables are never exposed over Supabase's auto-generated REST endpoints.

### 2.3 Store Supabase CLI secrets in GitHub

In GitHub, go to **Settings -> Secrets and variables -> Actions -> Secrets** and add these three secrets (under **Repository secrets** or the **`production-db`** Environment secrets):

- `SUPABASE_ACCESS_TOKEN`
- `SUPABASE_PROJECT_REF`
- `SUPABASE_DB_PASSWORD`

### 2.4 Run `DB Migrate` to create the schema & base roles

1. In GitHub, go to **Actions -> DB Migrate -> Run workflow** (with **Branch: `main`**) -> click **Run workflow**.
2. Open the queued run, click **Review deployments**, check **`production-db`**, and click **Approve and deploy**.
3. Wait for `Push database migrations` to turn green. This creates the `content` schema, tables, functions, and `NOLOGIN` roles `pipeline_writer` and `backend_reader`.

### 2.5 Create least-privilege Postgres login roles

1. In your local terminal, generate two alphanumeric/hex passwords so special URI characters (`@`, `:`, `/`, `#`, `?`, `%`) cannot break connection string parsing:

   ```sh
   openssl rand -hex 16   # password for luckybenkyou_pipeline
   openssl rand -hex 16   # password for luckybenkyou_backend
   ```

2. In the Supabase Dashboard, go to **SQL Editor -> New query**, paste the SQL below with your two generated passwords, and click **Run**:

   ```sql
   CREATE ROLE luckybenkyou_pipeline WITH LOGIN PASSWORD '<PIPELINE_PASSWORD>';
   GRANT pipeline_writer TO luckybenkyou_pipeline;

   CREATE ROLE luckybenkyou_backend WITH LOGIN PASSWORD '<BACKEND_PASSWORD>';
   GRANT backend_reader TO luckybenkyou_backend;
   ```

   - `data-pipeline` connects as `luckybenkyou_pipeline` and inherits `pipeline_writer`.
   - `backend` connects as `luckybenkyou_backend` with `DB_ROLE=backend_reader` (`SET LOCAL ROLE backend_reader` inside read-only transactions).

### 2.6 Build Supavisor Session Pooler URIs & store them in GitHub

GitHub-hosted runners and Lambda functions without VPC NAT do not use IPv6-only direct Supabase hosts (`db.<ref>.supabase.co`). Always use the **Supavisor Session Pooler** (IPv4, port **`5432`** — **not** transaction mode on port `6543`, because `backend` uses `SET LOCAL ROLE` and prepared statements).

1. In the Supabase Dashboard top bar, click **Connect -> Connection String -> Method: Session pooler** (verify it ends in `:5432/postgres`).
2. Copy the exact pooler hostname shown for your project (e.g. `aws-0-ap-southeast-1.pooler.supabase.com` or `aws-1-...`), replace `postgres.<ref>:[YOUR-PASSWORD]` with each role username/password, and append `?sslmode=require`:

   ```text
   PIPELINE_DB_URL=postgresql://luckybenkyou_pipeline.<SUPABASE_PROJECT_REF>:<PIPELINE_PASSWORD>@<EXACT_POOLER_HOST>:5432/postgres?sslmode=require
   BACKEND_DB_URL=postgresql://luckybenkyou_backend.<SUPABASE_PROJECT_REF>:<BACKEND_PASSWORD>@<EXACT_POOLER_HOST>:5432/postgres?sslmode=require
   ```

3. In GitHub, go to **Settings -> Secrets and variables -> Actions -> Secrets** and store:
   - **`PIPELINE_DB_URL`** as a **Repository secret** *(must be Repository, not Environment, because `pipeline-refresh.yml`'s `build-and-stage` job runs before the `production-data` gate)*.
   - **`BACKEND_DB_URL`** as a **Repository secret** (or under **`production-deploy`** Environment secrets).

---

## Stage 3 — Populate Your First Live Dataset

> **Why now:** `deploy-backend.yml` verifies `GET /v1/health` returns HTTP `200`, which returns `503` until at least one `live` dataset exists in `content.dataset_versions`.

1. In GitHub, go to **Actions -> Monthly Data Pipeline Refresh -> Run workflow**.
2. Keep `levels` as `N5` (or comma-separated levels) and click **Run workflow**.
3. Wait for `build-and-stage` to finish, open the workflow run summary to inspect the **Dataset Version Diff** table, then click **Review deployments -> approve `production-data`**.
4. Wait for the `promote` job to succeed.

---

## Stage 4 — Provision AWS Lambda, Function URL & Deploy Backend

You can run all AWS commands below in **AWS CloudShell** (no local AWS CLI install required).

### 4.1 Open AWS CloudShell & set shell variables

1. Sign in at [console.aws.amazon.com](https://console.aws.amazon.com/).
2. In the **top-right corner**, select your AWS region (e.g. **Singapore `ap-southeast-1`** or **Sydney `ap-southeast-2`**). Any region works identically as long as `AWS_REGION` in GitHub matches.
3. Click the **`>_` (CloudShell)** icon in the top bar and wait for the terminal prompt.
4. Set your shell variables (adjust `AWS_REGION` if you chose a region other than `ap-southeast-1`):

   ```sh
   export AWS_REGION="ap-southeast-1"
   export LAMBDA_FUNCTION_NAME="luckybenkyou-api"
   export GITHUB_REPO="Lol-Hi/luckybenkyou"
   export AWS_ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
   echo "Account: $AWS_ACCOUNT_ID | Region: $AWS_REGION"
   ```

### 4.2 Create GitHub OIDC provider & deployer IAM role

1. Create the GitHub OIDC identity provider (once per AWS account):

   ```sh
   aws iam create-open-id-connect-provider \
     --url "https://token.actions.githubusercontent.com" \
     --client-id-list "sts.amazonaws.com" || true
   ```

2. Check whether your repository uses **GitHub Immutable OIDC Subject Claims** (enabled by default on repos created after July 2026). Run this in your **local terminal**:

   ```sh
   gh api repos/Lol-Hi/luckybenkyou/actions/oidc/customization/sub --jq .sub_claim_prefix
   ```

   - If it outputs e.g. `repo:Lol-Hi@36950115/luckybenkyou@1500079477`, set `OIDC_SUB_PREFIX` in CloudShell to that exact string.
   - Otherwise, use `repo:${GITHUB_REPO}`.

3. Create the least-privilege `luckybenkyou-github-deployer` role in CloudShell:

   ```sh
   export OIDC_SUB_PREFIX="repo:${GITHUB_REPO}"   # Replace with gh api output if immutable subject claims are enabled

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
           "lambda:GetFunctionUrlConfig",
           "lambda:ListVersionsByFunction",
           "lambda:DeleteFunction"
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

### 4.3 Create Lambda execution role & 14-day CloudWatch log group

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

*(The 10-second pause lets IAM propagate `luckybenkyou-api-exec` before creating the Lambda function.)*

### 4.4 Create placeholder Lambda function, `live` alias & Function URL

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

### 4.5 Print & store AWS values in GitHub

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

In GitHub (**Settings -> Secrets and variables -> Actions**), store:
- **Secrets** tab (Repository or **`production-deploy`** Environment):
  - `AWS_ROLE_ARN` = bare `arn:aws:iam::<account-id>:role/luckybenkyou-github-deployer` (without the `AWS_ROLE_ARN=` label)
- **Variables** tab (**Repository variables**):
  - `AWS_REGION` = your chosen region (e.g. `ap-southeast-1` or `ap-southeast-2`)
  - `LAMBDA_FUNCTION_NAME` = `luckybenkyou-api`
  - `VITE_API_BASE_URL` = `https://<id>.lambda-url.<region>.on.aws` (no trailing slash)

### 4.6 Set a `$0.01` cost safety net & free-tier guardrails

1. In the AWS Console search bar, search **Budgets** -> **AWS Budgets -> Create budget -> Use a template (simplified) -> Zero spend budget**.
2. Enter your email address and click **Create budget** (free alert if any charge exceeds `$0.01`).
3. **Avoid paid add-ons:** Do **not** attach the Lambda function to a VPC (avoids NAT Gateway charges), do **not** create an API Gateway, and do **not** use CloudWatch Synthetics Canaries (billed per run). For uptime monitoring on `GET /v1/health`, use a free external monitor (e.g. UptimeRobot free tier) — this also keeps Supabase's free tier from auto-pausing after 7 days of zero traffic.

### 4.7 Run `Deploy Backend`

1. In GitHub, go to **Actions -> Deploy Backend -> Run workflow** (Branch: `main`) -> click **Run workflow**.
2. Approve the **`production-deploy`** environment gate.
3. Confirm the final step prints `{"status":"ok","dataset_version":"..."}` with HTTP `200`.

---

## Stage 5 — Provision Vercel, Deploy Web & Wire CORS

### 5.1 Import the project in Vercel

1. Sign in at [vercel.com](https://vercel.com), click **Add New -> Project**, and import `Lol-Hi/luckybenkyou`.
2. Set **Root Directory** to `apps/web`.
3. In **Project Settings -> General -> Root Directory**, ensure **Include source files outside of the Root Directory in the Build Step** is enabled so workspace dependencies (`packages/api-client`, `packages/quiz-core`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`) are included.

*How [`apps/web/vercel.json`](../apps/web/vercel.json) works in this monorepo:*
- `installCommand`: `pnpm install --frozen-lockfile`
- `buildCommand`: `pnpm --filter @luckybenkyou/web build` (`tsc --noEmit && vite build`)
- `outputDirectory`: `dist` (relative to `apps/web`)
- `git.deploymentEnabled.main`: `false` — disables duplicate automatic production builds on `main` pushes so production deploys run exclusively through GitHub Actions (`production-deploy`), while keeping automatic PR preview deployments enabled.
- `rewrites` / `headers`: SPA fallback to `/index.html` + `X-Content-Type-Options`, `Referrer-Policy`, and `X-Frame-Options` headers.

### 5.2 Add `VITE_API_BASE_URL` in Vercel

In Vercel **Project Settings -> Environment Variables**, add `VITE_API_BASE_URL` for both **Production** and **Preview** environments pointing to your Lambda Function URL (no trailing slash).

### 5.3 Retrieve Vercel credentials & store in GitHub

Find these three values in Vercel:
- **`VERCEL_TOKEN`:** Click your top-right avatar -> **Account Settings -> Tokens -> Create**.
- **`VERCEL_ORG_ID`:** Go to your Team/Account **Settings -> General -> Team ID** (or read `orgId` from `.vercel/project.json` after `vercel link`).
- **`VERCEL_PROJECT_ID`:** Go to **Project Settings -> General -> Project ID** (or read `projectId` from `.vercel/project.json`).

In GitHub (**Settings -> Secrets and variables -> Actions -> Secrets**, Repository or **`production-deploy`** Environment), store:
- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

### 5.4 Run `Deploy Web`

1. In GitHub, go to **Actions -> Deploy Web -> Run workflow** (Branch: `main`) -> click **Run workflow**.
2. Approve the **`production-deploy`** environment gate.
3. Copy your aliased production domain from the deploy logs or Vercel dashboard (e.g. `https://luckybenkyou.vercel.app`).

### 5.5 Wire `CORS_ALLOWED_ORIGINS` & re-deploy backend once

1. In GitHub (**Settings -> Secrets and variables -> Actions -> Variables**), add:
   - `CORS_ALLOWED_ORIGINS` = `https://luckybenkyou.vercel.app,https://luckybenkyou-*-luck-heng-s-team.vercel.app` *(exact production URL plus single-label `*` wildcard for Vercel PR previews, with no trailing slashes)*
2. Run **Actions -> Deploy Backend -> Run workflow** once more (approve `production-deploy`) so Lambda picks up `CORS_ALLOWED_ORIGINS`. *(Until this step completes, browsers on the Vercel app will fail to load `/v1/meta` due to CORS.)*
3. Open your Vercel URL in the browser and verify levels, topics, and quiz generation load cleanly.

---

## Stage 6 — Enable Automatic Deploys

Once all workflows and the live web app work end-to-end:

1. In GitHub (**Settings -> Secrets and variables -> Actions -> Variables**), add:
   - `ENABLE_AUTO_DEPLOY` = `true`

Future merges to `main` are orchestrated by [`.github/workflows/cd.yml`](../.github/workflows/cd.yml): once `CI` (`ci-gate`) passes on `main`, `cd.yml` detects changed paths and runs only the affected deploy workflows in strict dependency order (**`db-migrate` -> `deploy-backend` -> `deploy-web`**), with post-deploy smoke tests and your GitHub Environment approval gates intact.

In addition, automated production maintenance stays active at `$0/month`:
- **Scheduled health check & Supabase keep-alive:** [`.github/workflows/healthcheck.yml`](../.github/workflows/healthcheck.yml) runs every 3 days (`cron: "0 4 */3 * *"`) against `/v1/health`, `/v1/meta`, `/v1/quizzes`, and the web app, keeping Supabase's free tier active past the 7-day inactivity window.
- **Retired dataset pruning:** [`.github/workflows/pipeline-refresh.yml`](../.github/workflows/pipeline-refresh.yml) runs `pipeline prune --keep 3` after promotion so old datasets do not accumulate.
- **Lambda version pruning:** [`.github/workflows/deploy-backend.yml`](../.github/workflows/deploy-backend.yml) keeps `live` plus the newest 5 versions (fail-soft until `lambda:ListVersionsByFunction` and `lambda:DeleteFunction` are in `luckybenkyou-github-deployer`).

---

## Reference — GitHub Environments, Secrets & Variables

### GitHub Environments

| Environment | Used By | Purpose |
|---|---|---|
| `production-db` | `.github/workflows/db-migrate.yml` (called by `cd.yml`) | Gates `supabase db push --remote --yes` |
| `production-data` | `.github/workflows/pipeline-refresh.yml` (`promote` job) | Gates atomic `staging -> live` dataset promotion |
| `production-deploy` | `.github/workflows/deploy-backend.yml`, `.github/workflows/deploy-web.yml` (called by `cd.yml`) | Gates production AWS Lambda and Vercel deployments |

### GitHub Secrets

| Secret | Scope | Created In |
|---|---|---|
| `SUPABASE_ACCESS_TOKEN` | Repo or `production-db` | Stage 2.3 |
| `SUPABASE_PROJECT_REF` | Repo or `production-db` | Stage 2.3 |
| `SUPABASE_DB_PASSWORD` | Repo or `production-db` | Stage 2.3 |
| `PIPELINE_DB_URL` | **Repository** *(required)* | Stage 2.6 |
| `BACKEND_DB_URL` | Repo or `production-deploy` | Stage 2.6 |
| `AWS_ROLE_ARN` | Repo or `production-deploy` | Stage 4.5 |
| `VERCEL_TOKEN` | Repo or `production-deploy` | Stage 5.3 |
| `VERCEL_ORG_ID` | Repo or `production-deploy` | Stage 5.3 |
| `VERCEL_PROJECT_ID` | Repo or `production-deploy` | Stage 5.3 |

### GitHub Repository Variables

| Variable | Example | Created In |
|---|---|---|
| `AWS_REGION` | `ap-southeast-1` | Stage 4.5 |
| `LAMBDA_FUNCTION_NAME` | `luckybenkyou-api` | Stage 4.5 |
| `VITE_API_BASE_URL` | `https://<id>.lambda-url.<region>.on.aws` | Stage 4.5 |
| `CORS_ALLOWED_ORIGINS` | `https://luckybenkyou.vercel.app,https://luckybenkyou-*-luck-heng-s-team.vercel.app` | Stage 5.5 |
| `ENABLE_AUTO_DEPLOY` | `true` | Stage 6 |

---

## Operations — Rollback Procedures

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
