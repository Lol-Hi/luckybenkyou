# Data Model Overview

`supabase/migrations/` is the single owner of the database schema (implemented in WP2). This document describes the target logical structure.

## Schemas & Access Control

- **`content` schema:** Written exclusively by `data-pipeline`, read by `backend`. **Excluded from Supabase's auto-generated PostgREST API** (`db_schemas` / RLS) so internal content tables are not directly exposed to browsers.
- **`app` schema (deferred):** User profiles linked to Supabase Auth, quiz attempts, item results, and spaced-repetition state.

Database roles:
- `pipeline_writer`: read/write on `content`.
- `backend_reader`: read-only on `content`.

## `content` Tables

Every content table is partitioned by `dataset_version` (included in primary keys and foreign keys) so staging loads never interfere with the active `live` dataset.

| Table | Purpose | Key Columns |
|---|---|---|
| `dataset_versions` | Version registry & atomic promotion | `id` (PK), `status` (`staging` \| `live` \| `retired`), `openjlpt_ref`, `templates_hash`, `spec_hash`, `summary` (`jsonb`), `created_at`, `promoted_at` |
| `vocab` | Normalized OpenJLPT entries | `dataset_version`, `id`, `openjlpt_id`, `jmdict_id`, `word`, `reading`, `romaji`, `meanings` (`text[]`), `role`, `conj_class`, `jlpt_level`, `noun_subtypes` (`text[]`), `is_transitive`, `is_intransitive` |
| `grammar_templates` | Raw template metadata | `dataset_version`, `id`, `written`, `jlpt_level`, `topics` (`text[]`), `description`, `source` (`jsonb`) |
| `grammar_forms` | Expanded form variants | `dataset_version`, `id`, `template_id`, `written`, `result_role`, `result_head_slot`, `result_features` (`jsonb`) |
| `grammar_slots` | Ordered slots per form | `dataset_version`, `form_id`, `position`, `slot_id`, `role`, `surface`, `lexeme_id`, `pool_id`, `alias`, `features` (`jsonb`), `quiz_types` (`text[]`), `excluded_distractors` (`text[]`) |
| `candidate_pools` | Deduplicated vocab pools | `dataset_version`, `id`, `role`, `constraints` (`jsonb`) |
| `pool_members` | Vocab membership in pools | `dataset_version`, `pool_id`, `vocab_id` |
| `slot_grammar_candidates` | Valid nested forms per slot | `dataset_version`, `form_id`, `position`, `candidate_form_id` |

## Atomic Dataset Promotion

1. `data-pipeline` creates a new row in `dataset_versions` with `status = 'staging'`, bulk-loads all rows via `COPY`, and runs invariant checks.
2. Promotion runs in a single transaction: marks the current `live` version as `retired` and sets the target `staging` version to `live`.
3. The Go backend polls `dataset_versions` for the `live` ID and swaps its in-memory snapshot atomically when it changes.

## Future Syllabus Extension

Later increments will add `syllabi`, `syllabus_units`, `vocab_syllabus_units`, and `grammar_syllabus_units` so JLPT sits alongside textbooks such as Genki and Minna no Nihongo.
