# Database (`supabase/`)

Supabase Postgres configuration, `content` schema migrations, least-privilege roles (`backend_reader`, `pipeline_writer`), atomic promotion functions, and local seed data (`seed-v1`). See [`docs/data-model.md`](../docs/data-model.md) for the ER diagram and schema reference, and [`docs/dev-guides/data-pipeline.md`](../docs/dev-guides/data-pipeline.md) for loader internals.

## Layout

- `config.toml`: Local Supabase CLI config (`content` excluded from `[api].schemas`).
- `migrations/`: Authoritative SQL DDL for `content` schema, roles, tables, indexes, RLS policies, and functions.
- `seed.sql`: Fixture dataset `'seed-v1'` (`live`) matching [`spec/examples/filled-grammar-sample.json`](../spec/examples/filled-grammar-sample.json).
- `tests/verify_schema.sql`: Transactional checks for seed counts, role privileges, atomic promotion, and cascade pruning.

## Local Commands

```bash
# Start local Supabase stack (macOS Colima users: set DOCKER_HOST if needed)
supabase start

# Apply all migrations and load supabase/seed.sql from scratch
supabase db reset

# Run schema, role-permission, and atomic promotion checks
docker exec -i supabase_db_luckybenkyou psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/tests/verify_schema.sql
```

## Cloud

Database migrations run via [`.github/workflows/db-migrate.yml`](../.github/workflows/db-migrate.yml). See [Stage 2 of the Deployment Runbook](../docs/deployment.md#stage-2--provision-supabase--run-database-migrations).
