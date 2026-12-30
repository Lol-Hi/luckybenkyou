# Data Pipeline (`data-pipeline/`)

Python pipeline (`luckybenkyou_pipeline`) that fetches [OpenJLPT](https://github.com/evanclan/OpenJLPT/) vocabulary and cleans hand-authored grammar templates into validated, versioned datasets. All runtime grammaticality decisions happen here offline before `backend/` reads the data.

## Database Architecture Summary

Processed datasets live in the Postgres `content` schema managed by [`supabase/`](../supabase/README.md). Every content table is partitioned by `dataset_version` with `ON DELETE CASCADE`, and `content` is excluded from PostgREST. `data-pipeline/` writes to `staging` rows as `pipeline_writer` and promotes one version to `live` atomically; see [`docs/data-model.md`](../docs/data-model.md).

## Setup

### Local
```bash
cd data-pipeline
uv sync
```

Run commands with `uv run pipeline ...` (DB commands accept `--db-url` or `PIPELINE_DB_URL`):

```bash
# 1. Fetch OpenJLPT JSON, metadata, and pinned WordNet lexicons into data/
uv run pipeline fetch --levels N5

# 2. Normalize vocab, tag nouns/verbs via WN-JA, expand templates, compute pools/collocations/siblings, validate
uv run pipeline build --levels N5
# (Pass --noun-overrides-path or --verb-overrides-path to override defaults)

# 3. Validate templates and built artifacts against spec/
uv run pipeline validate

# 4. Load built artifacts into Postgres content.* staging
uv run pipeline load --db-url postgresql://postgres:postgres@127.0.0.1:54322/postgres --version-id n5-v1

# 5. Print Markdown diff summary comparing staging vs live
uv run pipeline diff --db-url postgresql://postgres:postgres@127.0.0.1:54322/postgres --version-id n5-v1

# 6. Atomically promote staging -> live
uv run pipeline promote --db-url postgresql://postgres:postgres@127.0.0.1:54322/postgres --version-id n5-v1

# 7. Prune old retired dataset versions (keep newest 3)
uv run pipeline prune --db-url postgresql://postgres:postgres@127.0.0.1:54322/postgres --keep 3

# Or run fetch -> build -> validate (plus load/diff if PIPELINE_DB_URL is set):
uv run pipeline all --levels N5
```

#### Testing & Verification
```bash
# Unit + golden tests (offline, zero network)
uv run pytest tests/unit tests/golden

# Full test suite including Postgres integration test (requires running Supabase)
PIPELINE_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres uv run pytest -v

# Linting, type checking, and dead-code check
uv run ruff check .
uv run ruff check --select F401,F841
uv run pyright
uv run vulture src/ --min-confidence 80
```

### Cloud
Production dataset refreshes run via [`.github/workflows/pipeline-refresh.yml`](../.github/workflows/pipeline-refresh.yml) with environment approval. See [Stage 2](../docs/deployment.md#stage-2--provision-supabase--run-database-migrations) and [Stage 3 of the Deployment Runbook](../docs/deployment.md#stage-3--populate-your-first-live-dataset).

## High-Level Architecture

- [`src/luckybenkyou_pipeline/`](src/luckybenkyou_pipeline/cli.py): CLI, OpenJLPT & WordNet fetchers, WN-JA semantic tagger, expander, pool builders, validator, and loader.
- [`config/wn_noun_anchor_map.json`](config/wn_noun_anchor_map.json): Maps WordNet noun concept anchors to LuckyBenkyou semantic tags.
- [`config/noun_semantic_overrides.json`](config/noun_semantic_overrides.json): Temporary overrides and sense splits for nouns missing or conflicting in WordNet.
- [`config/wn_verb_anchor_map.json`](config/wn_verb_anchor_map.json): Maps WordNet verb concept anchors to argument collocation tags.
- [`config/verb_collocation_overrides.json`](config/verb_collocation_overrides.json): Overrides for Japanese-specific verb collocations and feature-dependent rules missing from WordNet.
- [`templates/grammar/`](templates/grammar/n5/core.json): Hand-authored grammar templates (`n5/core.json`).
- [`spec/`](../spec/README.md): Read-only schemas, `forms.yaml`, and conjugation rules used for validation.
- [`backend/`](../backend/README.md): Consumes the promoted `live` dataset snapshot from [`supabase/`](../supabase/README.md).
- [`docs/dev-guides/data-pipeline.md`](../docs/dev-guides/data-pipeline.md): Sub-component internals, data-flow diagrams, and implemented feature log.

## Main Features

- Fetches OpenJLPT vocabulary with pinned commit SHA metadata and normalizes entries by part of speech.
- Tags nouns offline using Japanese WordNet, applies temporary overrides and sense splits, and validates against `spec/`.
- Resolves verb-argument collocations offline, lints fixed-verb templates, and pre-computes narrowed noun pools per driver verb.
- Expands compact `form`/`forms`/`vary` template aliases into canonical `spec/forms.yaml` feature bundles.
- Builds symmetric vocabulary and nested grammar candidate pools (`vocab_candidate_pools` and `grammar_candidate_pools`).
- Detects sibling grammar templates to populate `excluded_distractors` for particle questions.
- Loads versioned staging datasets into Postgres and promotes them atomically after invariant checks.

## Roadmap

### Next
- Expand grammar templates to cover JLPT N4 through N1 and beyond.

### Later
- Add adjective-noun attribute pairing using WN-JA adjective `attribute` relations.
- Evaluate a Japanese syntactic valency resource for complex particle patterns (`へ`, `で`, open `に`) and point-in-time vs. relative time modeling.
- Explore build-time template shorthand (such as multi-surface particles) before expanding N4–N1 templates.
- Evaluate `omw-ja:2.0` and `ja-ginza` to improve N4–N1 lexical coverage and reduce overrides.
- Support additional syllabi such as Minna no Nihongo and Genki.
