# Backend Agent Instructions

- **Owned by:** WP4 (`internal/conjugation/` + codegen) and WP5 (all other files under `backend/` + `.github/workflows/ci-backend.yml`).
- **Reads (do not edit):** `spec/`, `supabase/migrations/`.
- **Invariants:**
  - Never hand-edit generated files (`internal/api/gen`, `internal/conjugation/rules_gen.go`, `internal/store`). Always regenerate via `go generate` / `sqlc` / `oapi-codegen`.
  - Conjugation engine must pass 100% of `spec/conjugation/golden/*.csv`.
  - Reject snapshots containing feature bundles or conjugation classes unsupported by the compiled engine.
  - Update this file and `backend/README.md` with exact `go test` / `golangci-lint` / `sqlc` commands in WP4/WP5.

## Conjugation Commands (WP4)

- Regenerate rules from `spec/`: `go generate ./internal/conjugation/...` (uses `gopkg.in/yaml.v3` in `internal/conjugation/cmd/genrules` only; `internal/conjugation` runtime remains stdlib-only).
- Test & golden CSV verification: `go test -race -v ./internal/conjugation/...`
- Fuzz & benchmark: `go test -fuzz=FuzzConjugate -fuzztime=5s ./internal/conjugation` and `go test -bench=. ./internal/conjugation/...`
- Static check: `go vet ./...`

## Skills Guidance

- **Scoped skill installed:** [`test-driven-development`](.agents/skills/test-driven-development/SKILL.md) — use Red-Green-Refactor for conjugation rules, generator, blanker, store, and HTTP handler tests.
- **Recommended Go style skill (select strictly ONE, after inspecting its `SKILL.md`):**
  - `spf13/go-skills` (compact, modern Go idioms), **or**
  - `cxuu/golang-skills` (Google/Uber/Effective Go), **or**
  - A small, curated subset from `eduardo-sl/go-agent-skills` (do **not** load all ~35 skills into context at once).
  - **Anti-overlap warning:** Never combine multiple Go style packs in the same workspace.

## Dead-Code Purge Plan

Before completing any backend feature or refactor:
1. Establish a green baseline: `go test ./...`.
2. Scan for unreachable functions and unused code:
   - `go run golang.org/x/tools/cmd/deadcode ./...`
   - `golangci-lint run` (with `unused` enabled)
   - **Protect generated & entrypoint code:** Exclude `internal/api/gen/`, `internal/conjugation/rules_gen.go`, `internal/store/`, and `cmd/api/` from deletions.
3. Delete confirmed dead handwritten code only.
4. Re-run `go test ./...` and `golangci-lint run` to verify a clean pass.
