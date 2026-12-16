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

# Reset local Supabase database and apply migrations + seed
db-reset:
	supabase db reset

# Regenerate code from spec/ (Go conjugation rules + TypeScript OpenAPI client)
gen:
	cd backend && go generate ./internal/conjugation/...
	pnpm --filter @luckybenkyou/api-client gen

# Run unit/golden tests across all implemented components
test: spec-check
	cd data-pipeline && uv run pytest tests/unit tests/golden
	cd backend && go test -race ./internal/conjugation/...
	pnpm test

# Run linters and type checks across all implemented components
lint:
	cd data-pipeline && uv run ruff check . && uv run pyright
	cd backend && go vet ./...
	pnpm lint
	pnpm typecheck

# Start local development stack (full API+Web wired in WP5; mocked Web via pnpm --filter @luckybenkyou/web dev)
dev:
	@echo "Full Go API + Web stack will be wired in WP5. To run mocked web now: VITE_USE_MOCKS=true pnpm --filter @luckybenkyou/web dev"
