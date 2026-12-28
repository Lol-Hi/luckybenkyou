# Backend Agent Instructions

- **Owned by:** WP4 (`internal/conjugation/` + codegen) and WP5 (all other files under `backend/` + `.github/workflows/ci-backend.yml`).
- **Reads (do not edit):** `spec/`, `supabase/migrations/`.
- **Invariants:**
  - Never hand-edit generated files (`internal/api/gen/server.gen.go`, `internal/conjugation/rules_gen.go`, `internal/store/`). Always regenerate via `go generate` / `sqlc` / `oapi-codegen`.
  - Conjugation engine must pass 100% of `spec/conjugation/golden/*.csv`.
  - Reject snapshots containing feature bundles or conjugation classes unsupported by the compiled engine.

## Exact Commands (macOS `/opt/homebrew/bin/go`)

Run from `backend/`:

- **Regenerate conjugation rules from `spec/`:**
  `PATH=/opt/homebrew/bin:$PATH /opt/homebrew/bin/go generate ./internal/conjugation/...`
- **Regenerate OpenAPI server & models from `spec/openapi/quiz-api.v1.yaml`:**
  `PATH=/opt/homebrew/bin:$PATH /opt/homebrew/bin/go generate ./internal/api/gen/...`
- **Regenerate `sqlc` store from `db/queries/content.sql` and `../supabase/migrations/`:**
  `CGO_CFLAGS="-DHAVE_STRCHRNUL=1" PATH=/opt/homebrew/bin:$PATH /opt/homebrew/bin/go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.28.0 generate`
- **Unit + OpenAPI contract tests:**
  `/opt/homebrew/bin/go test -count=1 -race -v ./...`
- **Full tests including Postgres integration (`seed-v1` + `DB_ROLE=backend_reader`):**
  `BACKEND_TEST_DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres" /opt/homebrew/bin/go test -count=1 -race -v ./...`
- **Static analysis & binary builds:**
  `/opt/homebrew/bin/go vet ./... && /opt/homebrew/bin/go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.16.0 run ./... && /opt/homebrew/bin/go build ./cmd/api && GOOS=linux GOARCH=arm64 CGO_ENABLED=0 /opt/homebrew/bin/go build -tags lambda.norpc -ldflags="-s -w" -o /tmp/bootstrap ./cmd/lambda`
- **Conjugation fuzz & benchmark:**
  `/opt/homebrew/bin/go test -fuzz=FuzzConjugate -fuzztime=5s ./internal/conjugation && /opt/homebrew/bin/go test -bench=. ./internal/conjugation/...`

## Skills Guidance

Load these automatically in [Stage 2](../AGENTS.md#stage-2-implement):

- **Coding standards:** [`coding-standards`](../.agents/skills/coding-standards/SKILL.md) with Go idioms in [`references/go.md`](../.agents/skills/coding-standards/references/go.md).
- **Code documentation:** [`code-documentation`](../.agents/skills/code-documentation/SKILL.md) with GoDoc rules in [`references/go.md`](../.agents/skills/code-documentation/references/go.md) (excluding generated files).
- **Scoped skill installed:** [`test-driven-development`](.agents/skills/test-driven-development/SKILL.md) (plus [`writing-good-tests.md`](.agents/skills/test-driven-development/writing-good-tests.md)) — use Red-Green-Refactor for production logic and bug fixes (excluding generated code, config, and behavior-preserving refactors already covered by green tests).

## Dead-Code Purge Plan

Before completing any backend feature or refactor:
1. Establish a green baseline: `/opt/homebrew/bin/go test -race ./...`.
2. Scan for unreachable functions from `./cmd/api/...` and `./cmd/lambda/...`:
   - `PATH=/opt/homebrew/bin:$PATH /opt/homebrew/bin/go run golang.org/x/tools/cmd/deadcode@latest ./cmd/api/... ./cmd/lambda/...`
   - **Protect generated & test-helper code:** Exclude `internal/api/gen/`, `internal/conjugation/rules_gen.go`, `internal/store/`, `cmd/api/`, and `cmd/lambda/` from deletions; inspect only non-generated handwritten packages.
3. Delete confirmed dead handwritten code only.
4. Re-run `/opt/homebrew/bin/go test -race ./...` and `/opt/homebrew/bin/go vet ./...` to verify a clean pass.

## Documentation

- Read [`README.md`](README.md#roadmap) and [`docs/dev-guides/backend.md`](../docs/dev-guides/backend.md) before starting work.
- Follow [Stage 3: Document](../AGENTS.md#stage-3-document) (`doc-gardening`, `doc-fidelity`, `writing-clearly-and-concisely`, and `mermaid-diagrams`) before finishing and verify with `just docs-check`.
- Never leave a finished item in `README.md#roadmap` or a stale reference in docs.
