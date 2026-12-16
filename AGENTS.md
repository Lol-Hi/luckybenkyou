# Repository Agent Instructions

These rules apply to every AI agent working in `luckybenkyou`. Read this file alongside the `AGENTS.md` inside your target component before making changes.

## Workflow & Git Conventions

- **Branch naming:** `wp<N>-<slug>` (for example `wp1-contracts`, `wp3-data-pipeline`).
- **Commits:** Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat(spec): ...`, `fix(backend): ...`, `chore(repo): ...`).
- **Scope:** Only create or modify files inside the paths assigned to your work package.

## Folder Ownership Map

| Work Package | Owns | Reads (do not edit) |
|---|---|---|
| **WP0** Foundation | Root files, `docs/`, `.github/` (skeletons), `justfile` | — |
| **WP1** Contracts | `spec/` | `data-pipeline/templates/` |
| **WP2** Database | `supabase/`, `docs/data-model.md`, `.github/workflows/ci-db.yml` | `spec/` |
| **WP3** Data Pipeline | `data-pipeline/`, `.github/workflows/{ci-pipeline,pipeline-refresh}.yml` | `spec/`, `supabase/migrations/` |
| **WP4** Conjugation Engine | `backend/internal/conjugation/`, conjugation codegen | `spec/conjugation/`, `spec/forms.yaml` |
| **WP5** Quiz Service | `backend/` (except `internal/conjugation/`), `.github/workflows/ci-backend.yml` | `spec/`, `supabase/migrations/` |
| **WP6** Web & JS Packages | `apps/web/`, `packages/api-client/`, `packages/quiz-core/`, `.github/workflows/ci-js.yml` | `spec/openapi/` |
| **WP7** Deploy | Deploy workflows, hosting config, hosting ADR | All |
| **WP8** Mobile | `apps/mobile/` | `packages/*`, `spec/openapi/` |

## Core Invariants

1. **Contracts in `spec/` are read-only outside WP1.** If you need a contract change, draft a proposal in `docs/adr/` per [ADR 0012](docs/adr/0012-contract-change-process.md) and stop rather than modifying `spec/` directly.
2. **Generated code is committed; generated data is never committed.**
   - Committed (drift-checked in CI): `backend/internal/api/gen`, `backend/internal/conjugation/rules_gen.go`, `backend/internal/store`, `packages/api-client/src/gen`. Never hand-edit generated files.
   - Gitignored: `data-pipeline/data/*` (except `.gitkeep`) per [ADR 0009](docs/adr/0009-generated-data-out-of-git.md).
3. **Never write tests that hit the live network** (e.g. OpenJLPT on GitHub). Use frozen fixtures.
4. **Update both `README.md` and `AGENTS.md`** in your owned component before finishing a work package.

## Component Guides

- [`spec/AGENTS.md`](spec/AGENTS.md)
- [`supabase/AGENTS.md`](supabase/AGENTS.md)
- [`data-pipeline/AGENTS.md`](data-pipeline/AGENTS.md)
- [`backend/AGENTS.md`](backend/AGENTS.md)
- [`apps/web/AGENTS.md`](apps/web/AGENTS.md)
- [`apps/mobile/AGENTS.md`](apps/mobile/AGENTS.md)
- [`packages/api-client/AGENTS.md`](packages/api-client/AGENTS.md)
- [`packages/quiz-core/AGENTS.md`](packages/quiz-core/AGENTS.md)
