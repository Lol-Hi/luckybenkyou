# Data Model Overview

`supabase/migrations/` owns the Postgres schema. This reference covers schemas, access roles, tables, indexes, and dataset lifecycle functions.

## Schemas & Access Control

- **`content` schema:** `data-pipeline/` writes to it, and `backend/` reads it. `supabase/config.toml` excludes it from PostgREST by setting `[api].schemas = ["public"]`. All privileges on `content` are revoked from `PUBLIC`, `anon`, and `authenticated`, with RLS enabled on all tables.
- **`app` schema (deferred):** Will store user profiles, quiz attempts, item results, and spaced-repetition state.

Database `NOLOGIN` roles decouple credentials from permissions so every connection obeys least privilege:
- `backend_reader`: Grants `USAGE` on `content` and `SELECT` on all tables, while denying writes and `EXECUTE` on promotion or pruning functions. Even if the API process is compromised, it cannot corrupt or delete `content.*` rows.
- `pipeline_writer`: Grants read, write, and DDL privileges on `content`, plus `EXECUTE` on `content.promote_dataset_version` and `content.prune_retired_versions`. Keeping `pipeline_writer` scoped to `content` isolates batch loads from future `app.*` user tables and blocks browser `anon`/`authenticated` access.

## Entity-Relationship Model

```mermaid
erDiagram
    dataset_versions ||--o{ vocab : versions
    dataset_versions ||--o{ grammar_templates : versions
    dataset_versions ||--o{ grammar_forms : versions
    dataset_versions ||--o{ vocab_candidate_pools : versions
    dataset_versions ||--o{ grammar_candidate_pools : versions
    grammar_templates ||--o{ grammar_forms : expands_to
    vocab_candidate_pools ||--o{ vocab_pool_members : contains
    vocab ||--o{ vocab_pool_members : joins
    grammar_candidate_pools ||--o{ grammar_pool_members : contains
    grammar_forms ||--o{ grammar_pool_members : joins
    grammar_forms ||--o{ grammar_slots : defines
    vocab ||--o{ grammar_slots : fixes_lexeme
    vocab_candidate_pools ||--o{ grammar_slots : supplies_vocab
    grammar_candidate_pools ||--o{ grammar_slots : supplies_grammar
    grammar_slots ||--o{ grammar_slots : collocates_with
    dataset_versions ||--o{ slot_collocation_pools : versions
    grammar_slots ||--o{ slot_collocation_pools : narrows
    vocab ||--o{ slot_collocation_pools : driven_by
    vocab_candidate_pools ||--o{ slot_collocation_pools : maps_vocab
    grammar_candidate_pools ||--o{ slot_collocation_pools : maps_grammar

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
        text[] semantic_tags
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
    vocab_candidate_pools {
        text dataset_version PK
        text id PK
        text role
    }
    vocab_pool_members {
        text dataset_version PK
        text vocab_pool_id PK,FK
        text vocab_id PK,FK
    }
    grammar_candidate_pools {
        text dataset_version PK
        text id PK
        text role
        text bundle_id
        text max_jlpt_level
    }
    grammar_pool_members {
        text dataset_version PK
        text grammar_pool_id PK,FK
        text candidate_form_id PK,FK
    }
    grammar_slots {
        text dataset_version PK
        text form_id PK,FK
        int position PK
        text slot_id UK
        text role
        text lexeme_id FK
        text vocab_pool_id FK
        text grammar_pool_id FK
        text collocates_with_slot FK
    }
    slot_collocation_pools {
        text dataset_version PK
        text form_id PK,FK
        text slot_id PK,FK
        text driver_vocab_id PK,FK
        text vocab_pool_id FK
        text grammar_pool_id FK
    }
```
*Entity-relationship diagram of the versioned `content` schema tables, pools, and verb collocation mappings.*

- **Version Partitioning:** `dataset_versions` partitions all child tables via `dataset_version` with `ON DELETE CASCADE`.
- **Template Expansion:** Each `grammar_templates` row expands into `grammar_forms` with ordered `grammar_slots`.
- **Slot Filling:** `grammar_slots` point either directly to `vocab_candidate_pools` and `grammar_candidate_pools`, or through `slot_collocation_pools` when `collocates_with_slot` is set.

## `content` Tables

Every child table includes `dataset_version` in its primary key and composite foreign keys with `ON DELETE CASCADE` for three reasons:
- **Version isolation:** `staging`, `live`, and `retired` snapshots coexist in the same tables without primary-key collisions on stable IDs like `n1-no-n2`.
- **Referential integrity:** Composite foreign keys make cross-version links impossible at the database level, so a slot in one version can never point to a pool or vocab row in another.
- **Clean pruning:** `ON DELETE CASCADE` lets Postgres delete an old `dataset_versions` row and clean up all nine child tables atomically with zero orphaned rows.

| Table | Purpose | Why Key Fields Exist |
|---|---|---|
| `dataset_versions` | Version registry & atomic promotion | Provenance hashes (`openjlpt_ref`, `templates_hash`, `spec_hash`) and `summary` support pre-promotion audits, while `created_at` and `promoted_at` order rollback and pruning history. |
| `vocab` | Normalized OpenJLPT entries | Stores `reading`, `romaji`, and `meanings` for display and grading, while `noun_subtypes`, `semantic_tags`, and transitivity flags preserve linguistic constraints without re-parsing raw OpenJLPT tags. |
| `grammar_templates` | Raw template metadata | Keeps display metadata (`written`, `description`) and the original `source` JSON so expanded forms stay traceable to their authored template. |
| `grammar_forms` | Expanded form variants | Captures resolved output grammar (`result_head_slot`, `result_features`) so nesting logic knows how the whole pattern behaves inside another slot. |
| `vocab_candidate_pools` | Shared vocab pools | Records the `constraints` JSON that generated the pool so vocab pool membership remains self-describing and auditable. |
| `vocab_pool_members` | Vocab membership in pools | Pure join table letting multiple slots share one vocab list instead of duplicating candidate rows per form. |
| `grammar_candidate_pools` | Shared nested grammar pools | Records the `constraints` JSON that generated the pool so nested form membership remains self-describing and auditable. |
| `grammar_pool_members` | Form membership in grammar pools | Pure join table letting multiple slots share one nested form list instead of duplicating candidate rows per slot. |
| `grammar_slots` | Ordered slots per form | Orders slots via `position` for sentence assembly, stores fixed text (`surface`, `reading`) or `lexeme_inline` fallbacks, holds target inflection fields (`alias`, `features`, `bundle_id`), references `vocab_pool_id`, `grammar_pool_id`, and `collocates_with_slot`, and stores `quiz_types` and `excluded_distractors`. |
| `slot_collocation_pools` | Verb-narrowed slot pools | Maps `(form_id, slot_id, driver_vocab_id)` to narrowed `vocab_pool_id` and `grammar_pool_id` targets for collocated noun slots whose direct pool columns are `NULL`. |

### Indexes

- **Enforce one live dataset (`dataset_versions_single_live_idx`):** Partial unique index (`WHERE status = 'live'`) guarantees at the database level that concurrent promotions can never leave two `live` versions active.
- **Filter templates by JLPT level (`grammar_templates_version_jlpt_idx`):** Speeds up version-scoped queries and audits by `jlpt_level` without scanning every template in the dataset.
- **Look up forms per template (`grammar_forms_version_template_idx`):** Indexes the `grammar_templates` foreign key so querying expanded variants for a template—or cascading deletes—avoids full table scans.
- **Reverse-index vocab membership (`vocab_pool_members_version_vocab_idx`):** Indexes the non-leading `vocab_id` foreign key so Postgres can find all vocab pools containing a word and cascade `vocab` deletes efficiently.
- **Reverse-index nested grammar membership (`grammar_pool_members_version_form_idx`):** Indexes the non-leading `candidate_form_id` foreign key so Postgres can enforce referential integrity and cascade `grammar_forms` deletes without scanning all links.
- **Reverse-index collocation lookups (`slot_collocation_pools_version_*_idx`):** Indexes `(dataset_version, driver_vocab_id)` plus partial non-null indexes on `vocab_pool_id` and `grammar_pool_id` so cascading deletes stay fast.

## Atomic Dataset Promotion & Pruning

Staging loads plus single-transaction promotion give zero-downtime refreshes so `backend/` never reads half-loaded or empty tables during a pipeline run. Locking `content.dataset_versions` in `EXCLUSIVE` mode alongside `dataset_versions_single_live_idx` guarantees concurrent promotions cannot leave zero or two `live` datasets. Keeping only the newest three retired versions bounds storage growth while preserving recent snapshots for quick rollback or inspection.

Both lifecycle functions run with `SET search_path = content, pg_temp` and execute only for `pipeline_writer`:

1. `data-pipeline/` inserts a `content.dataset_versions` row with `status = 'staging'`, then loads rows via pipelined `INSERT`.
2. `content.promote_dataset_version(p_version_id text)` locks `content.dataset_versions` in `EXCLUSIVE` mode and verifies `p_version_id` is `staging`. It retires any existing `live` version and marks `p_version_id` as `live` inside one transaction.
3. `backend/` checks `content.dataset_versions` for the `live` ID via `cmd/api` polling or `cmd/lambda` lazy checks and swaps its snapshot.
4. `content.prune_retired_versions(p_keep integer DEFAULT 3)` deletes older retired versions. `ON DELETE CASCADE` removes dependent rows across the nine child tables.

## Local Seed & Schema Verification

- [`supabase/seed.sql`](../supabase/seed.sql) loads `'seed-v1'` (`live`) with 10 N5 vocab items and 2 grammar templates (`n1-no-n2`, `v-hou-ga-ii`), matching [`spec/examples/filled-grammar-sample.json`](../spec/examples/filled-grammar-sample.json).
- [`supabase/tests/verify_schema.sql`](../supabase/tests/verify_schema.sql) runs inside a single `BEGIN ... ROLLBACK` transaction so it can test live Postgres constraints, permissions, and destructive lifecycle operations without dirtying seed data:
  1. **Seed completeness:** Asserts the 9 seeded `content.*` tables have rows after `supabase db reset`, and `content.slot_collocation_pools` starts empty on `'seed-v1'`.
  2. **`backend_reader` least privilege:** Verifies `SELECT` succeeds on all 10 tables while `INSERT`, `promote_dataset_version`, and `prune_retired_versions` fail with `insufficient_privilege`.
  3. **PostgREST role isolation:** Verifies `anon` and `authenticated` cannot `SELECT` from `content.vocab` or `content.slot_collocation_pools`.
  4. **Atomic promotion & collocation constraints:** Confirms deferred `collocates_with_slot` inserts pass in SOV order, invalid targets and `CHECK` rules fail, and promoting `'test-v2'` retires `'seed-v1'` atomically.
  5. **Cascade pruning:** Verifies `content.prune_retired_versions(0)` deletes retired versions and cascades cleanly to all child tables, including `content.slot_collocation_pools`.
- `ci-db.yml` also checks that `supabase/config.toml` excludes `"content"` from `[api].schemas`.

For exact reset and verification commands, see [`supabase/README.md`](../supabase/README.md).


