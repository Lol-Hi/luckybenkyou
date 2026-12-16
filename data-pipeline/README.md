# Data Pipeline (`data-pipeline/`)

Python pipeline (`luckybenkyou_pipeline`) that fetches vocabulary from [OpenJLPT](https://github.com/evanclan/OpenJLPT/), normalizes records, expands grammar templates into canonical feature bundles, builds deduplicated candidate pools and feature-aware nested grammar candidates, detects particle sibling `excluded_distractors`, validates output against `spec/`, and loads versioned datasets into Supabase Postgres `content.*` tables.

## Setup

```bash
cd data-pipeline
uv sync
```

## CLI Commands

Run via `uv run pipeline ...` (all DB commands accept `--db-url` or `PIPELINE_DB_URL`):

```bash
# 1. Fetch OpenJLPT JSON + commit SHA metadata into data/raw/
uv run pipeline fetch --levels N5

# 2. Normalize vocab, expand templates, compute pools/candidates/siblings, validate
uv run pipeline build --levels N5

# 3. Validate templates and built artifacts against spec/
uv run pipeline validate

# 4. Load built artifacts into Postgres content.* staging
uv run pipeline load --db-url postgresql://postgres:postgres@127.0.0.1:54322/postgres --version-id n5-v1

# 5. Print Markdown diff summary comparing staging vs live
uv run pipeline diff --db-url postgresql://postgres:postgres@127.0.0.1:54322/postgres --version-id n5-v1

# 6. Atomically promote staging -> live
uv run pipeline promote --db-url postgresql://postgres:postgres@127.0.0.1:54322/postgres --version-id n5-v1

# Or run fetch -> build -> validate (plus load/diff if PIPELINE_DB_URL is set):
uv run pipeline all --levels N5
```

## Tests & Quality Checks

```bash
# Unit + golden tests (offline, zero network)
uv run pytest tests/unit tests/golden

# Full test suite including Postgres integration test (requires running Supabase/Postgres)
PIPELINE_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres uv run pytest -v

# Linting, type checking, and dead-code check
uv run ruff check .
uv run ruff check --select F401,F841
uv run pyright
uv run vulture src/ --min-confidence 80
```

## Layout

- `src/luckybenkyou_pipeline/`: packaged pipeline modules (`cli.py`, `spec.py`, `models/`, `fetch/`, `process/`, `validate/`, `load/`).
- `templates/grammar/`: hand-authored grammar templates (`n5/core.json`).
- `tests/`: `unit/`, `golden/`, `integration/`, and frozen `fixtures/`.
- `data/`: gitignored working directory for fetched and built JSON artifacts (only `.gitkeep` is tracked).
