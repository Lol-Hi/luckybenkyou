set shell := ["zsh", "-cu"]

default:
	@just --list

# Install workspace dependencies (will be populated as WP2-WP6 land)
setup:
	@echo "Setup placeholders: uv sync (WP3), go mod download (WP4/WP5), pnpm install (WP6)"

# Validate shared contracts and golden conjugation tables in spec/
spec-check:
	python3 spec/scripts/check_spec.py

# Regenerate code from spec/ and db/queries/ (populated in WP4-WP6)
gen:
	@echo "Code generation not yet wired (WP4/WP5/WP6)."

# Run all component test suites
test: spec-check
	@echo "Component test suites will be wired as WP2-WP6 land."

# Run linters across components
lint:
	@echo "Linters will be wired as WP2-WP6 land."

# Reset local Supabase database (populated in WP2)
db-reset:
	@echo "Supabase migrations not yet initialized (WP2)."

# Start local development stack (populated in WP5/WP6)
dev:
	@echo "Dev stack will be wired in WP5/WP6."
