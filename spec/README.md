# Shared Contracts (`spec/`)

Single source of truth for LuckyBenkyou across Python (`data-pipeline/`), Go (`backend/`), and TypeScript (`apps/*`, `packages/*`). See [`docs/dev-guide.md`](../docs/dev-guide.md) for how contracts bind the system.

## Contents

| Path | Purpose |
|---|---|
| `forms.yaml` | Canonical feature dimensions, `role_shapes` defaults/applicability, `bundle_id_order`, textbook aliases, and hint label rules |
| `semantic-tags.yaml` | Canonical semantic tag taxonomy across `animacy`, `category`, and `narrow` axes |
| `schemas/grammar-template.schema.json` | JSON Schema (Draft 2020-12) for hand-authored grammar templates |
| `schemas/filled-grammar.schema.json` | JSON Schema (Draft 2020-12) for `data-pipeline` output (pools, templates, expanded forms) |
| `schemas/vocab.schema.json` | JSON Schema (Draft 2020-12) for normalized vocabulary records |
| `conjugation/steps.yaml` | Maps `(role, shape, bundle)` to an ordered list of morphological steps |
| `conjugation/rules.yaml` | Declarative multi-step conjugation rules for all 21 N5 classes + intermediate classes |
| `conjugation/golden/*.csv` | Acceptance test tables (`verbs.csv`, `adjectives.csv`, `nouns_adverbs.csv`) |
| `openapi/quiz-api.v1.yaml` | OpenAPI 3.0.3 REST contract for `/v1/health`, `/v1/meta`, and `/v1/quizzes` |
| `examples/n5-templates.json` | Migrated N5 templates + `Vたほうがいい` example |
| `examples/semantic-templates.json` | Example templates using `semantic_tags`, `allow_nesting`, and `collocates_with` constraints |
| `examples/filled-grammar-sample.json` | Sample filled-grammar output |
| `examples/collocation-filled-sample.json` | Sample filled-grammar output with verb-narrowed `collocations` mappings |
| `examples/vocab-sample.json` | Sample normalized vocabulary records across all roles |
| `scripts/check_spec.py` | Validation script and reference conjugation interpreter |

## Semantic Tag Taxonomy

`semantic-tags.yaml` defines 16 noun tags grouped into `animacy`, `category`, and `narrow` axes. Offline taggers expand `implies` links so each tagged noun stores its full closure.

Every `NounSlot` requires `semantic_tags` or `collocates_with`, and `Noun` `ExplicitResult` requires `semantic_tags`. `NounSlot.semantic_tags` uses `any_of` matching and fails closed on untagged nouns. `check_spec.py` validates example templates, live grammar templates, and strict rejection rules.

## Validation

```sh
python3 spec/scripts/check_spec.py
# or
just spec-check
```
