# Data Model Overview

`supabase/migrations/` owns the Postgres schema. This reference covers schemas, access roles, tables, indexes, and dataset lifecycle functions.

## Schemas & Access Control

- **`content` schema:** `data-pipeline/` writes to it, and `backend/` reads it. `supabase/config.toml` excludes it from PostgREST by setting `[api].schemas = ["public"]`. All privileges on `content` are revoked from `PUBLIC`, `anon`, and `authenticated`, with RLS enabled on all tables.
- **`app` schema (deferred):** Will store user profiles, quiz attempts, item results, and spaced-repetition state.

Database `NOLOGIN` roles:
- `backend_reader`: Grants `USAGE` on `content` and `SELECT` on all tables. Denies writes and `EXECUTE` on promotion or pruning functions.
- `pipeline_writer`: Grants read, write, and DDL privileges on `content`. Grants `EXECUTE` on `content.promote_dataset_version` and `content.prune_retired_versions`.

## Entity-Relationship Model

```mermaid
erDiagram
    dataset_versions ||--o{ vocab : versions
    dataset_versions ||--o{ grammar_templates : versions
    dataset_versions ||--o{ grammar_forms : versions
    dataset_versions ||--o{ candidate_pools : versions
    grammar_templates ||--o{ grammar_forms : expands_to
    candidate_pools ||--o{ pool_members : contains
    vocab ||--o{ pool_members : joins
    grammar_forms ||--o{ grammar_slots : defines
    vocab ||--o{ grammar_slots : fixes_lexeme
    candidate_pools ||--o{ grammar_slots : supplies
    grammar_slots ||--o{ slot_grammar_candidates : nests
    grammar_forms ||--o{ slot_grammar_candidates : candidate

    dataset_versions {
        text id PK
        text status
        timestamptz promoted_at
    }
    vocab {
        text dataset_version PK
        text id PK
        text word
        text role
        text conj_class
        text jlpt_level
    }
    grammar_templates {
        text dataset_version PK
        text id PK
        text jlpt_level
        text[] topics
    }
    grammar_forms {
        text dataset_version PK
        text id PK
        text template_id FK
        text result_role
    }
    candidate_pools {
        text dataset_version PK
        text id PK
        text role
    }
    pool_members {
        text dataset_version PK
        text pool_id PK,FK
        text vocab_id PK,FK
    }
    grammar_slots {
        text dataset_version PK
        text form_id PK,FK
        int position PK
        text slot_id UK
        text role
        text lexeme_id FK
        text pool_id FK
    }
    slot_grammar_candidates {
        text dataset_version PK
        text form_id PK,FK
        int position PK,FK
        text candidate_form_id PK,FK
    }
```
*Entity-relationship diagram of the versioned `content` schema tables and foreign-key relationships.*

- **Version Partitioning:** `dataset_versions` partitions all seven child tables via `dataset_version` with `ON DELETE CASCADE`.
- **Template Expansion:** Each `grammar_templates` row expands into `grammar_forms` with ordered `grammar_slots`.
- **Slot Filling:** `grammar_slots` branch to `candidate_pools` (`pool_members`) for vocab or `slot_grammar_candidates` for nested forms.

## `content` Tables

Every `content` table includes `dataset_version` in its primary key and composite foreign keys with `ON DELETE CASCADE`. Staging loads never affect the `live` dataset, and pruning retired versions cascades cleanly.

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

- `dataset_versions_single_live_idx`: Partial unique index `ON content.dataset_versions ((true)) WHERE status = 'live'` enforcing at most one `live` version.
- `grammar_templates_version_jlpt_idx` on `grammar_templates(dataset_version, jlpt_level)`.
- `grammar_forms_version_template_idx` on `grammar_forms(dataset_version, template_id)`.
- `pool_members_version_vocab_idx` on `pool_members(dataset_version, vocab_id)`.
- `slot_grammar_candidates_version_candidate_idx` on `slot_grammar_candidates(dataset_version, candidate_form_id)`.

## Atomic Dataset Promotion & Pruning

Both lifecycle functions run with `SET search_path = content, pg_temp` and execute only for `pipeline_writer`:

1. `data-pipeline/` inserts a `content.dataset_versions` row with `status = 'staging'`, then loads rows via pipelined `INSERT`.
2. `content.promote_dataset_version(p_version_id text)` locks `content.dataset_versions` in `EXCLUSIVE` mode and verifies `p_version_id` is `staging`. It retires any existing `live` version and marks `p_version_id` as `live` inside one transaction.
3. `backend/` polls `content.dataset_versions` for the `live` ID and swaps its in-memory snapshot atomically on change.
4. `content.prune_retired_versions(p_keep integer DEFAULT 3)` deletes older retired versions. `ON DELETE CASCADE` removes dependent rows across the seven child tables.

## Local Seed & Verification

- [`supabase/seed.sql`](../supabase/seed.sql) loads `'seed-v1'` (`live`) with 10 N5 vocab items and 2 grammar templates (`n1-no-n2`, `v-hou-ga-ii`). It matches [`spec/examples/filled-grammar-sample.json`](../spec/examples/filled-grammar-sample.json).
- [`supabase/tests/verify_schema.sql`](../supabase/tests/verify_schema.sql) tests seed counts, `backend_reader` read-only access, `anon`/`authenticated` denial, atomic promotion, and cascade pruning.

## Future Syllabus Extension

Later increments will add `syllabi`, `syllabus_units`, `vocab_syllabus_units`, and `grammar_syllabus_units`. This will place JLPT alongside textbooks like Genki and Minna no Nihongo.
