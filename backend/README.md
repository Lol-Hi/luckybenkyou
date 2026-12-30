# Backend (`backend/`)

Go HTTP service serving `/v1/health`, `/v1/meta`, and `/v1/quizzes` from [`spec/openapi/quiz-api.v1.yaml`](../spec/openapi/quiz-api.v1.yaml). At runtime, it loads the `live` `content.*` snapshot into memory and checks conjugation support. It then assembles seeded items, inflects words, and blanks target slots.

## Setup

### Local

#### Code Generation
Regenerate conjugation rules, OpenAPI server bindings, and `sqlc` queries (on Linux, omit `CGO_CFLAGS`):

```sh
cd backend
go generate ./internal/conjugation/...
go generate ./internal/api/gen/...
CGO_CFLAGS="-DHAVE_STRCHRNUL=1" go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.28.0 generate
```

#### Running Locally
Start local Supabase (`supabase start` from repo root), then run the API server:

```sh
cd backend
BACKEND_DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
DB_ROLE="backend_reader" \
PORT="8080" \
CORS_ALLOWED_ORIGINS="http://localhost:5173" \
go run ./cmd/api
```

#### Environment Variables

| Variable | Default | Description |
|---|---|---|
| `BACKEND_DB_URL` | *(required)* | Postgres connection string |
| `PORT` | `8080` | HTTP listen port (`cmd/api` only) |
| `DB_ROLE` | `""` | Optional Postgres role assumed via `SET LOCAL ROLE` in read-only transactions |
| `DB_MAX_CONNS` | `0` (`2` in `cmd/lambda`) | Maximum Postgres pool connections |
| `RELOAD_INTERVAL` | `30s` | Snapshot polling interval (`cmd/api`) or lazy refresh TTL (`cmd/lambda`) |
| `MAX_DEPTH` | `1` | Maximum recursive nested grammar form expansion depth |
| `MAX_NESTED_SLOTS` | `1` | Maximum nested grammar clauses expanded per quiz item (`0` disables nesting) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated origins (supports single-label `*` host wildcards) |
| `LOG_LEVEL` | `info` | `slog` level (`debug`, `info`, `warn`, `error`) |

#### Testing & Verification
```sh
cd backend

# Unit + OpenAPI contract tests
go test -count=1 -race -v ./...

# Full suite including Postgres integration tests (against local Supabase)
BACKEND_TEST_DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
go test -count=1 -race -v ./...

# Static analysis & dead-code check
go vet ./...
go run golang.org/x/tools/cmd/deadcode@latest ./cmd/api/... ./cmd/lambda/...

# Conjugation fuzz & benchmark
go test -fuzz=FuzzConjugate -fuzztime=5s ./internal/conjugation
go test -bench=. ./internal/conjugation/...

# Build binaries & container image
go build ./cmd/api
GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -tags lambda.norpc -ldflags="-s -w" -o bootstrap ./cmd/lambda
docker build -t luckybenkyou-backend:local .
```

### Cloud
Production runs [`cmd/lambda/`](cmd/lambda/main.go) on AWS Lambda behind a Function URL. See [Stage 4 of the Deployment Runbook](../docs/deployment.md#stage-4--provision-aws-lambda-function-url--deploy-backend).

## High-Level Architecture

- [`cmd/api/`](cmd/api/main.go) & [`cmd/lambda/`](cmd/lambda/main.go): Local HTTP server and AWS Lambda entrypoints.
- [`internal/api/`](internal/api/server.go) & [`internal/config/`](internal/config/config.go): OpenAPI strict server handlers, middleware, and env config.
- [`internal/content/`](internal/content/manager.go) & [`internal/store/`](internal/store/content.sql.go): Read-only `sqlc` loader and atomic `Snapshot` manager reading [`docs/data-model.md`](../docs/data-model.md).
- [`internal/generator/`](internal/generator/generator.go), [`internal/conjugation/`](internal/conjugation/engine.go), & [`internal/blanker/`](internal/blanker/blanker.go): Seeded form sampling, rule-driven inflection with furigana, and distractor blanking.
- [`spec/`](../spec/README.md) & [`apps/`](../apps/README.md): Shared OpenAPI/conjugation contracts and web/mobile clients.
- [`docs/dev-guides/backend.md`](../docs/dev-guides/backend.md): Sub-component details, request sequence diagrams, and implemented feature log.

## Main Features

- Serves `/v1/health`, `/v1/meta`, and `/v1/quizzes` strictly validated against the OpenAPI v1 contract.
- Loads `live` `content.*` snapshots into memory and swaps versions atomically without dropping requests.
- Conjugates verbs, adjectives, nouns, and adverbs at request time with kanji/okurigana furigana splitting.
- Generates reproducible quizzes from `(dataset_version, form_id, seed)` with nested grammar slot and verb collocation support.
- Builds multiple-choice distractors and typed-mode hints while excluding valid sibling particles.

## Roadmap

### Next
- Add user login and authentication.
- Add per-learner progress tracking.

### Later
- Support additional quiz types beyond fill-in-the-blank.
