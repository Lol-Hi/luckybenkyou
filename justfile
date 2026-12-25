set shell := ["zsh", "-cu"]

export PATH := "/opt/homebrew/bin:" + env("PATH")

default:
	@just --list

# Install workspace dependencies across Python, Go, and JS
setup:
	cd data-pipeline && uv sync
	cd backend && go mod download
	pnpm install

# Validate shared contracts and golden conjugation tables in spec/
spec-check:
	python3 spec/scripts/check_spec.py

# Validate documentation links, Mermaid diagrams, structure, and prose limits
docs-check:
	python3 -m unittest scripts/test_check_docs.py
	python3 scripts/check_docs.py

# Reset local Supabase database and apply migrations + seed
db-reset:
	supabase db reset

# Regenerate code from spec/ and db/queries/
gen:
	cd backend && go generate ./internal/conjugation/...
	cd backend && go generate ./internal/api/gen/...
	cd backend && CGO_CFLAGS="-DHAVE_STRCHRNUL=1" go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.28.0 generate
	pnpm --filter @luckybenkyou/api-client gen

# Run unit/golden tests across all implemented components
test: spec-check
	cd data-pipeline && uv run pytest tests/unit tests/golden
	cd backend && go test -race ./...
	pnpm test

# Run linters and type checks across all implemented components
lint:
	cd data-pipeline && uv run ruff check . && uv run pyright
	cd backend && go vet ./...
	cd backend && go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.16.0 run ./...
	pnpm lint
	pnpm typecheck

# Run the Go quiz API server against local Supabase Postgres
dev-api:
	cd backend && BACKEND_DB_URL="${BACKEND_DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}" DB_ROLE="${DB_ROLE:-backend_reader}" PORT="${PORT:-8080}" CORS_ALLOWED_ORIGINS="${CORS_ALLOWED_ORIGINS:-http://localhost:5173}" go run ./cmd/api

# Run the React web app against the local Go API
dev-web:
	VITE_API_BASE_URL="${VITE_API_BASE_URL:-http://localhost:8080}" pnpm --filter @luckybenkyou/web dev

# Start both the Go quiz API and React web app together (requires running local Supabase)
dev:
	trap 'kill 0' EXIT; \
	just dev-api & \
	just dev-web & \
	wait
