# Backend (`backend/`)

Go HTTP service serving the LuckyBenkyou Quiz API. Loads the active `live` `content` snapshot into memory, samples grammar forms and slot candidates deterministically from a seed, conjugates words at request time using rules generated from `spec/conjugation/`, and blanks target slots.

- `internal/conjugation/` is implemented in **WP4** (rule tables generated from `spec/forms.yaml`, `spec/conjugation/steps.yaml`, and `spec/conjugation/rules.yaml`).
- `internal/config/`, `internal/content/`, `internal/generator/`, `internal/blanker/`, `internal/api/`, `internal/store/`, `cmd/api/`, `cmd/lambda/`, and `Dockerfile` are implemented in **WP5** (with `cmd/lambda/` added for AWS Lambda + Function URL production hosting).

## Code Generation

Regenerate conjugation rules, OpenAPI strict server models/handlers, and `sqlc` store queries:

```sh
cd backend
/opt/homebrew/bin/go generate ./internal/conjugation/...
/opt/homebrew/bin/go generate ./internal/api/gen/...
CGO_CFLAGS="-DHAVE_STRCHRNUL=1" /opt/homebrew/bin/go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.28.0 generate
```

(On Linux, `CGO_CFLAGS` is not required for `sqlc`.)

## Running Locally

Start local Supabase (`supabase start` from repo root), then run the API server:

```sh
cd backend
BACKEND_DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
DB_ROLE="backend_reader" \
PORT="8080" \
CORS_ALLOWED_ORIGINS="http://localhost:5173" \
/opt/homebrew/bin/go run ./cmd/api
```

### Environment Variables

| Variable | Default | Description |
|---|---|---|
| `BACKEND_DB_URL` | *(required)* | Postgres connection string |
| `PORT` | `8080` | HTTP listen port (`cmd/api` only) |
| `DB_ROLE` | `""` | Optional Postgres role assumed via `SET LOCAL ROLE` inside read-only transactions (e.g. `backend_reader`) |
| `DB_MAX_CONNS` | `0` (`pgxpool` default; `2` in `cmd/lambda`) | Maximum Postgres pool connections |
| `RELOAD_INTERVAL` | `30s` | Snapshot polling interval (`cmd/api`) or lazy refresh TTL (`cmd/lambda`) |
| `MAX_DEPTH` | `1` | Maximum recursive nested grammar form expansion depth |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated allowed CORS origins |
| `LOG_LEVEL` | `info` | `slog` level (`debug`, `info`, `warn`, `error`) |

## Testing & Verification

```sh
cd backend

# Unit + OpenAPI contract tests
/opt/homebrew/bin/go test -count=1 -race -v ./...

# Full suite including Postgres integration tests (against local Supabase)
BACKEND_TEST_DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
/opt/homebrew/bin/go test -count=1 -race -v ./...

# Static analysis & dead-code check
/opt/homebrew/bin/go vet ./...
/opt/homebrew/bin/go run golang.org/x/tools/cmd/deadcode@latest ./cmd/api/... ./cmd/lambda/...

# Conjugation fuzz & benchmark
/opt/homebrew/bin/go test -fuzz=FuzzConjugate -fuzztime=5s ./internal/conjugation
/opt/homebrew/bin/go test -bench=. ./internal/conjugation/...

# Build binaries & container image
/opt/homebrew/bin/go build ./cmd/api
GOOS=linux GOARCH=arm64 CGO_ENABLED=0 /opt/homebrew/bin/go build -tags lambda.norpc -ldflags="-s -w" -o bootstrap ./cmd/lambda
docker build -t luckybenkyou-backend:local .
```
