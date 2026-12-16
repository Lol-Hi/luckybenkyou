# Database (`supabase/`)

Supabase Postgres project configuration, migrations for the `content` (and future `app`) schema, least-privilege roles (`backend_reader`, `pipeline_writer`), atomic dataset promotion/pruning functions, local seed data (`seed-v1`), and schema verification tests.

Implemented in **WP2**. See [`docs/data-model.md`](../docs/data-model.md).

## Layout

- `config.toml` — Local Supabase CLI configuration (`content` explicitly excluded from `[api].schemas`).
- `migrations/` — Authoritative SQL DDL for `content` schema, roles, tables, indexes, RLS policies, and functions.
- `seed.sql` — Fixture dataset `'seed-v1'` (`live`) matching [`spec/examples/filled-grammar-sample.json`](../spec/examples/filled-grammar-sample.json).
- `tests/verify_schema.sql` — Transactional assertions for seed counts, role privileges, atomic promotion, and cascade pruning.

## Local Commands

```bash
# Start local Supabase stack (macOS Colima users: ensure DOCKER_HOST is set if needed)
supabase start

# Apply all migrations and load supabase/seed.sql from scratch
supabase db reset

# Run schema, role-permission, and atomic promotion checks
docker exec -i supabase_db_luckybenkyou psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/tests/verify_schema.sql
```
