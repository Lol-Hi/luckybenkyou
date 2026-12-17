# 0014: AWS Lambda + Function URL Backend Hosting

- **Status:** Accepted
- **Date:** 2026-12-17
- **Supersedes:** [ADR 0013](0013-hosting-and-deployment.md) (for backend compute hosting; Supabase `ap-southeast-1` and Vercel `apps/web` remain unchanged)

## Context

Under [ADR 0013](0013-hosting-and-deployment.md), the Go Quiz API backend was configured for Google Cloud Run in `asia-southeast1` (Singapore). However, keeping the project **100% permanently cost-free** after initial cloud sign-up credits expire surfaced two friction points on GCP:

1. Cloud Run's Always Free tier is calculated at Tier 1 rates while `asia-southeast1` is a Tier 2 region, leaving a small regional pricing delta above `$0`.
2. Container-based hosting requires Artifact Registry storage (limited to 0.5 GiB Always Free) and image cleanup policies to avoid storage fees.

We want permanent `$0/month` backend hosting in Singapore (`ap-southeast-1`, co-located in the exact same AWS region as Supabase Postgres) with zero container registry, API Gateway, or VPC/NAT Gateway charges.

## Decision

1. **AWS Lambda (`provided.al2023`, `arm64`, zip deployment) in `ap-southeast-1`:**
   - Add a dedicated Lambda entrypoint (`backend/cmd/lambda/main.go`) wrapping `api.NewRouter(...)` via `httpadapter.NewV2` (`github.com/awslabs/aws-lambda-go-api-proxy`).
   - Package and deploy a stripped static Linux `arm64` binary (`bootstrap` inside `function.zip`) directly to AWS Lambda (`256 MB` memory, `15s` timeout), avoiding ECR, S3 deploy buckets, API Gateway, and VPC/NAT Gateway costs.
   - AWS Lambda's permanent Always Free tier provides **1,000,000 requests/month** and **400,000 GB-seconds/month** (~1.6M active seconds/month at 256 MB) with no regional tier surcharge.
2. **Lambda Function URL (`--auth-type NONE`) on `live` Alias:**
   - Expose the `live` alias via a free Lambda Function URL (`https://<id>.lambda-url.ap-southeast-1.on.aws`) with both `lambda:InvokeFunctionUrl` and `lambda:InvokeFunction` public permissions.
   - Leave Function URL CORS **disabled** so `backend/internal/api/middleware.go` remains the single owner of CORS headers and `OPTIONS` preflight responses (preventing duplicate `Access-Control-Allow-Origin` headers).
   - Deployments publish an immutable Lambda version and atomically update the `live` alias, enabling one-command alias rollbacks.
3. **Lazy TTL Snapshot Reload & Bounded Pool:**
   - Because Lambda freezes background goroutines between invocations, `cmd/lambda` uses `content.Manager.ReloadIfStale(ctx, RELOAD_INTERVAL)` on incoming requests instead of `StartPolling`. Warm requests within `RELOAD_INTERVAL` (default `30s`) perform zero DB calls; the first request after `RELOAD_INTERVAL` checks `content.dataset_versions` and atomically swaps snapshots on promotion or rollback.
   - Default `DB_MAX_CONNS=2` on Lambda to keep concurrent Lambda instances well within Supabase Supavisor session pooler limits.
4. **Keyless CI/CD & Cost Guardrails:**
   - Authenticate GitHub Actions via OIDC (`aws-actions/configure-aws-credentials@v4` with `AWS_ROLE_ARN`) scoped strictly to `Lol-Hi/luckybenkyou` and `luckybenkyou-api*`.
   - Set CloudWatch log group `/aws/lambda/luckybenkyou-api` retention to **14 days** (well under the 5 GB Always Free log limit) and configure a `$0.01` AWS Zero-Spend Budget Alert.
5. **Local Dev & Container Portability Preserved:**
   - Keep `backend/cmd/api/main.go` and `backend/Dockerfile` unchanged so local development (`just dev-api`) and container builds remain intact.

## Consequences

- **Strictly `$0.00/month` idle and hobby-traffic cost** in Singapore (`ap-southeast-1`) with no expiring trial dependency.
- **Single-region co-location:** Lambda and Supabase both run in AWS `ap-southeast-1` over Supavisor session pooler (port `5432`, IPv4).
- **Dataset refresh propagation:** Dataset promotions or rollbacks take effect on the first request after `RELOAD_INTERVAL` (`30s`) rather than via a background ticker.
