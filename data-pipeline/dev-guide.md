# Data Pipeline Developer Guide

This guide details the internal stages of `data-pipeline/` (`luckybenkyou_pipeline`). For the system-wide view, see [`docs/dev-guide.md`](../docs/dev-guide.md).

## Overview

```mermaid
flowchart LR
    OpenJLPT["OpenJLPT"] --> Fetch
    Tpl["`templates/
    grammar/`"] --> Expand
    subgraph dp["data-pipeline/"]
        subgraph s_fetch["fetch/"]
            Fetch["openjlpt.py"]
        end
        subgraph s_proc["process/"]
            Vocab["vocab.py"]
            Expand["expand.py"]
            Pools["pools.py"]
            Cand["candidates.py"]
            Sib["siblings.py"]
            Vocab --> Pools
            Expand --> Pools
            Expand --> Cand
            Expand --> Sib
        end
        subgraph s_val["validate/"]
            Val["validator.py"]
        end
        subgraph s_load["load/"]
            Load["postgres.py"]
        end
        Fetch --> Vocab
        Pools --> Val
        Cand --> Val
        Sib --> Val
        Val --> Load
    end
    Load --> DB[("`supabase/
    content.*`")]
```
*Stage-by-stage data pipeline from OpenJLPT fetch and template expansion through validation to Postgres loading.*

- **Inputs:** Reads external `OpenJLPT` JSON and local `templates/grammar/` files.
- **Processing:** Normalizes vocabulary, expands templates, builds candidate pools, and detects sibling exclusions inside `data-pipeline/`.
- **Validation & Load:** Validates all artifacts against `spec/`, then writes versioned rows to `supabase/` `content.*`.

## Sub-Components

### CLI & Spec Loader
- **Purpose:** Exposes `pipeline` subcommands and loads read-only contracts from `spec/`.
- **Key files:** [`cli.py`](src/luckybenkyou_pipeline/cli.py), [`spec.py`](src/luckybenkyou_pipeline/spec.py), [`models/`](src/luckybenkyou_pipeline/models/filled.py)

`cli.py` wires `fetch`, `build`, `validate`, `load`, `diff`, `promote`, and `all` via Typer. `spec.py` loads `forms.yaml`, conjugation step/rule tables, and JSON schemas into Pydantic models.

### OpenJLPT Fetcher & Vocab Normalizer
- **Purpose:** Downloads pinned OpenJLPT JSON and normalizes entries into typed vocabulary records.
- **Key files:** [`fetch/openjlpt.py`](src/luckybenkyou_pipeline/fetch/openjlpt.py), [`process/vocab.py`](src/luckybenkyou_pipeline/process/vocab.py), [`models/vocab.py`](src/luckybenkyou_pipeline/models/vocab.py)

`fetch_openjlpt` resolves the upstream commit SHA and writes `data/raw/metadata.json` alongside level JSON files. `normalize_vocab` maps JMdict POS tags and conjugation classes into `VerbRecord`, `NounRecord`, `AdjectiveRecord`, or `AdverbRecord`.

### Template Expander
- **Purpose:** Expands compact grammar templates into canonical feature-bundled `ExpandedGrammarForm` variants.
- **Key files:** [`process/expand.py`](src/luckybenkyou_pipeline/process/expand.py), [`models/template.py`](src/luckybenkyou_pipeline/models/template.py), [`templates/grammar/n5/core.json`](templates/grammar/n5/core.json)

```mermaid
flowchart TD
    Raw["`Raw Template
    (form/forms/vary)`"] --> Alias["`resolve_alias_
    expr()`"]
    Alias --> Prod["`Cartesian product
    of slot variants`"]
    Prod --> Follow["`resolve_result()
    via follows slot`"]
    Follow --> FormID["`Collision-free
    form_id
    (template#slots)`"]
```
*Expansion of one raw grammar template into deterministic, collision-free `ExpandedGrammarForm` variants.*

- **Alias Resolution:** `resolve_alias_expr()` expands `form`, `forms`, and `vary` strings against `spec/forms.yaml`.
- **Variant Product:** Takes the Cartesian product of expanded slot variants for the template.
- **Head & IDs:** `resolve_result()` evaluates `follows` links to compute `result_features` and a collision-free `form_id`.

### Pools, Nested Candidates & Siblings
- **Purpose:** Precomputes candidate vocab pools, valid nested forms, and sibling particle exclusions.
- **Key files:** [`process/pools.py`](src/luckybenkyou_pipeline/process/pools.py), [`process/candidates.py`](src/luckybenkyou_pipeline/process/candidates.py), [`process/siblings.py`](src/luckybenkyou_pipeline/process/siblings.py), [`process/build.py`](src/luckybenkyou_pipeline/process/build.py)

`build_candidate_pools` deduplicates `(role, constraints)` across slots and matches eligible `vocab` IDs. `populate_grammar_candidates` links slots to nested `ExpandedGrammarForm` IDs whose `result_role` and `result_features` satisfy constraints. `populate_excluded_distractors` compares slot signatures across forms so alternative valid particles are excluded as distractors.

### Validator
- **Purpose:** Validates templates, normalized vocab, and built artifacts against `spec/`.
- **Key files:** [`validate/validator.py`](src/luckybenkyou_pipeline/validate/validator.py)

`validate_templates_data` checks JSON Schema compliance, `follows` references, and explicit `Particle` slots. `validate_filled_output` checks `filled-grammar.schema.json`, bundle compatibility against `role_shapes` and conjugation steps, and non-empty pools.

### Postgres Loader
- **Purpose:** Loads staging snapshots into `content.*`, diffs against `live`, and promotes versions atomically.
- **Key files:** [`load/postgres.py`](src/luckybenkyou_pipeline/load/postgres.py)

`load_to_staging` inserts a `staging` row in `content.dataset_versions` and bulk-loads child tables via pipelined `INSERT`. Pipelined `INSERT` replaced `COPY` for Postgres RLS compatibility. `compute_diff_markdown` summarizes added or removed template, form, vocab, and pool IDs before promotion.

## Key Flows

```mermaid
sequenceDiagram
    box transparent data-pipeline/
        participant CLI as cli.py
        participant Loader as load/postgres.py
    end
    participant DB as supabase/<br/>(content.*)

    CLI->>+Loader: load_to_staging(<br/>artifact, version_id)
    Loader->>+DB: INSERT dataset_versions<br/>(status = staging)
    deactivate DB
    Loader->>+DB: Pipelined INSERT<br/>across 7 child tables
    deactivate DB
    deactivate Loader

    CLI->>+Loader: compute_diff_markdown(<br/>version_id)
    Loader->>+DB: Query staging vs<br/>live IDs
    DB-->>-Loader: Snapshot IDs
    Loader-->>-CLI: Markdown diff summary

    CLI->>+Loader: promote_version(<br/>version_id)
    Loader->>+DB: SELECT content.<br/>promote_dataset_version
    DB-->>-Loader: Atomic swap<br/>staging -> live
    deactivate Loader
```
*Staging load, diff inspection, and atomic promotion flow against Supabase Postgres.*

- **CLI (`cli.py`):** Orchestrates staging load, diff preview, and promotion as separate steps for operator review.
- **Loader (`load/postgres.py`):** Inserts `staging` rows via pipelined `INSERT` and queries ID diffs against `live`.
- **Database (`supabase/`):** Swaps `staging` to `live` atomically inside `content.promote_dataset_version`.

## Testing & Verification

See [Testing & Verification in README.md](README.md#testing--verification) for exact commands. Unit and golden tests (`tests/unit/`, `tests/golden/`) use frozen fixtures in `tests/fixtures/` with zero network calls. Integration tests (`tests/integration/test_postgres_load.py`) verify staging loads, diffs, and atomic promotion against local Supabase.

## Implemented Features

| ID | Feature | Key files / entry points | Added in |
|---|---|---|---|
| `DP-01` | Fetch OpenJLPT vocabulary with commit SHA pinning | [`fetch/openjlpt.py`](src/luckybenkyou_pipeline/fetch/openjlpt.py) | WP3 |
| `DP-02` | Normalize vocabulary into typed POS records | [`process/vocab.py`](src/luckybenkyou_pipeline/process/vocab.py) | WP3 |
| `DP-03` | Expand `form`/`forms`/`vary` templates into canonical bundles ([diagram](#template-expander)) | [`process/expand.py`](src/luckybenkyou_pipeline/process/expand.py) | WP3 |
| `DP-04` | Build deduplicated candidate pools and nested candidates | [`process/pools.py`](src/luckybenkyou_pipeline/process/pools.py), [`process/candidates.py`](src/luckybenkyou_pipeline/process/candidates.py) | WP3 |
| `DP-05` | Detect sibling particle `excluded_distractors` | [`process/siblings.py`](src/luckybenkyou_pipeline/process/siblings.py) | WP3 |
| `DP-06` | Validate templates, bundles, and filled output against `spec/` | [`validate/validator.py`](src/luckybenkyou_pipeline/validate/validator.py) | WP3 |
| `DP-07` | Load staging rows via pipelined `INSERT`, diff, and promote atomically ([diagram](#key-flows)) | [`load/postgres.py`](src/luckybenkyou_pipeline/load/postgres.py) | WP3, #6 |
| `DP-08` | Prune old retired dataset versions after promotion | [`load/postgres.py`](src/luckybenkyou_pipeline/load/postgres.py), [`cli.py`](src/luckybenkyou_pipeline/cli.py) | #16 |
