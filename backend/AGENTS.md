# Backend Agent Instructions

- **Owned by:** WP4 (`internal/conjugation/` + codegen) and WP5 (all other files under `backend/` + `.github/workflows/ci-backend.yml`).
- **Reads (do not edit):** `spec/`, `supabase/migrations/`.
- **Invariants:**
  - Never hand-edit generated files (`internal/api/gen`, `internal/conjugation/rules_gen.go`, `internal/store`). Always regenerate via `go generate` / `sqlc` / `oapi-codegen`.
  - Conjugation engine must pass 100% of `spec/conjugation/golden/*.csv`.
  - Reject snapshots containing feature bundles or conjugation classes unsupported by the compiled engine.
  - Update this file and `backend/README.md` with exact `go test` / `golangci-lint` / `sqlc` commands in WP4/WP5.
