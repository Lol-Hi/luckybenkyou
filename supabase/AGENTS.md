# Supabase Agent Instructions

- **Owned by:** WP2 (Database).
- **Reads (do not edit):** `spec/`.
- **Commands (once WP2 is implemented):**
  - `supabase start`
  - `supabase db reset`
- **Invariants:**
  - `supabase/migrations/` is the sole owner of database DDL.
  - Exclude `content` schema from PostgREST exposed schemas.
  - `backend_reader` role must have read-only privileges on `content`.
  - Dataset promotion (`staging` -> `live`) must execute in a single atomic transaction.

## Skills Guidance

- **Use already-installed Antigravity plugin:** **Supabase** (`supabase` and `supabase-postgres-best-practices` skills, plus Supabase MCP tools).
- **Do not** download duplicate Postgres/Supabase skill packs or apply strict code-TDD (`test-driven-development`) to SQL migrations; verify instead via `supabase db reset`, role-permission assertions, and atomic promotion tests.

## Dead-Code & Migration Hygiene Plan

Before finishing any schema or migration change:
1. Review all migrations and seed scripts for orphaned helper functions, unused indexes, or stale staging/temporary tables.
2. Confirm `supabase db reset` runs cleanly from scratch and all defined roles, schemas, and functions are actively referenced.
