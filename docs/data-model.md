# Data Model Overview

`supabase/migrations/` is the single owner of the database schema (implemented in **WP2**). This document describes the implemented schema, access controls, indexes, and atomic lifecycle functions.

## Schemas & Access Control

- **`content` schema:** Written exclusively by `data-pipeline`, read by `backend`. **Excluded from Supabase's auto-generated PostgREST API** (`supabase/config.toml` sets `[api].schemas = ["public"]`), and all schema/table/function privileges are explicitly revoked from `PUBLIC`, `anon`, and `authenticated`. Row-level security (RLS) is also enabled on all `content` tables as defense-in-depth.
- **`app` schema (deferred):** User profiles linked to Supabase Auth, quiz attempts, item results, and spaced-repetition state.

Database roles (created idempotently as `NOLOGIN` roles):
- `backend_reader`: `USAGE` on `content` + `SELECT` on all current and future tables in `content` (via `ALTER DEFAULT PRIVILEGES`). Denied writes and denied `EXECUTE` on promotion/pruning functions.
- `pipeline_writer`: full read/write/DDL privileges on `content` + `EXECUTE` on `content.promote_dataset_version` and `content.prune_retired_versions`.

## `content` Tables

Every content table is partitioned by `dataset_version` (included in primary keys and composite foreign keys with `ON DELETE CASCADE`) so staging loads never interfere with the active `live` dataset and pruning a retired version cascades cleanly.

| Table | Purpose | Key Columns |
|---|---|---|
| `dataset_versions` | Version registry & atomic promotion | `id` (PK), `status` (`staging` \| `live` \| `retired`), `openjlpt_ref`, `templates_hash`, `spec_hash`, `summary` (`jsonb`), `created_at`, `promoted_at` |
| `vocab` | Normalized OpenJLPT entries | `dataset_version`, `id` (PK), `openjlpt_id`, `jmdict_id`, `word`, `reading`, `romaji`, `meanings` (`text[]`), `role`, `conj_class`, `jlpt_level`, `noun_subtypes` (`text[]`), `is_transitive`, `is_intransitive` |
| `grammar_templates` | Raw template metadata | `dataset_version`, `id` (PK), `written`, `jlpt_level`, `topics` (`text[]`), `description`, `source` (`jsonb`) |
| `grammar_forms` | Expanded form variants | `dataset_version`, `id` (PK), `template_id`, `written`, `result_role`, `result_head_slot`, `result_features` (`jsonb`) |
| `candidate_pools` | Deduplicated vocab pools | `dataset_version`, `id` (PK), `role`, `constraints` (`jsonb`) |
| `pool_members` | Vocab membership in pools | `dataset_version`, `pool_id`, `vocab_id` (PK) |
| `grammar_slots` | Ordered slots per form | `dataset_version`, `form_id`, `position` (PK), `slot_id` (UNIQUE per form), `role`, `surface`, `reading`, `lexeme_id`, `lexeme_inline` (`jsonb`), `pool_id`, `alias`, `features` (`jsonb`), `bundle_id`, `quiz_types` (`text[]`), `excluded_distractors` (`text[]`) |
| `slot_grammar_candidates` | Valid nested forms per slot | `dataset_version`, `form_id`, `position`, `candidate_form_id` (PK) |

### Indexes

- `dataset_versions_single_live_idx`: partial unique index `ON content.dataset_versions ((true)) WHERE status = 'live'` enforcing at most one `live` version at any time.
- `grammar_templates_version_jlpt_idx` on `grammar_templates(dataset_version, jlpt_level)`
- `grammar_forms_version_template_idx` on `grammar_forms(dataset_version, template_id)`
- `pool_members_version_vocab_idx` on `pool_members(dataset_version, vocab_id)`
- `slot_grammar_candidates_version_candidate_idx` on `slot_grammar_candidates(dataset_version, candidate_form_id)`

## Atomic Dataset Promotion & Pruning

Both lifecycle functions run with `SET search_path = content, pg_temp` and are executable only by `pipeline_writer`:

1. `data-pipeline` inserts a new row in `content.dataset_versions` with `status = 'staging'`, bulk-loads all rows via `COPY`, and runs invariant checks.
2. `content.promote_dataset_version(p_version_id text)` locks `content.dataset_versions` in `EXCLUSIVE` mode, verifies `p_version_id` exists and has `status = 'staging'`, retires the current `live` version (if any), and marks `p_version_id` as `live` with `promoted_at = now()` inside a single atomic transaction.
3. The Go backend polls `content.dataset_versions` for the `live` ID and swaps its in-memory snapshot atomically when it changes.
4. `content.prune_retired_versions(p_keep integer DEFAULT 3)` deletes retired versions beyond the `p_keep` most recently promoted/created ones; `ON DELETE CASCADE` removes all dependent rows across the 7 child tables.

## Local Seed & Verification

- `supabase/seed.sql` loads a consistent `'seed-v1'` (`live`) fixture with 10 N5 vocabulary entries (including `いい:adj-ix`), 2 grammar templates (`n1-no-n2` and `v-hou-ga-ii`), candidate pools, expanded forms, slots, and nested grammar candidates matching [`spec/examples/filled-grammar-sample.json`](../spec/examples/filled-grammar-sample.json).
- `supabase/tests/verify_schema.sql` verifies non-empty seed counts, `backend_reader` read-only enforcement, `anon`/`authenticated` denial, atomic promotion, invalid promotion errors, and cascade pruning inside a rolled-back transaction.

## Future Syllabus Extension

Later increments will add `syllabi`, `syllabus_units`, `vocab_syllabus_units`, and `grammar_syllabus_units` so JLPT sits alongside textbooks such as Genki and Minna no Nihongo.
