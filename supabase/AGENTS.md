# Supabase Agent Instructions

- **Owned by:** WP2 (Database), plus `docs/data-model.md` and `.github/workflows/ci-db.yml`.
- **Reads (do not edit):** `spec/`.
- **Commands:**
  - `supabase start`
  - `supabase db reset`
  - `docker exec -i supabase_db_luckybenkyou psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/tests/verify_schema.sql`
- **Invariants:**
  - `supabase/migrations/` is the sole owner of database DDL.
  - Exclude `content` schema from PostgREST exposed schemas (`supabase/config.toml` `[api].schemas = ["public"]`).
  - `backend_reader` role must have read-only privileges on `content` (no writes, no `EXECUTE` on promotion/pruning functions).
  - `anon` and `authenticated` must have zero privileges on `content`.
  - Dataset promotion (`staging` -> `live`) must execute in a single atomic transaction via `content.promote_dataset_version(text)`.

## Skills Guidance

Load these automatically in [Stage 2](../AGENTS.md#stage-2-implement):

- **Use already-installed Antigravity plugin:** **Supabase** (`supabase` and `supabase-postgres-best-practices` skills, plus Supabase MCP tools).
- **Do not** download duplicate Postgres/Supabase skill packs or apply strict code-TDD (`test-driven-development`) to SQL migrations; verify instead via `supabase db reset`, role-permission assertions, and atomic promotion tests (`supabase/tests/verify_schema.sql`).

## Dead-Code & Migration Hygiene Plan

Before finishing any schema or migration change:
1. Review all migrations and seed scripts for orphaned helper functions, unused indexes, or stale staging/temporary tables.
2. Confirm `supabase db reset` runs cleanly from scratch and all defined roles, schemas, and functions are actively referenced and covered by `supabase/tests/verify_schema.sql`.

## Documentation

- Read [`README.md`](README.md), [`docs/data-model.md`](../docs/data-model.md), and [`docs/dev-guides/data-pipeline.md`](../docs/dev-guides/data-pipeline.md) before starting work.
- Follow [Stage 3: Document](../AGENTS.md#stage-3-document) (`doc-gardening`, `doc-fidelity`, `writing-clearly-and-concisely`, and `mermaid-diagrams`) before finishing and verify with `just docs-check`.
- Never leave a stale schema, role, or command reference in docs.
