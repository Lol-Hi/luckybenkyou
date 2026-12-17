# Shared Contracts (`spec/`)

Single source of truth for LuckyBenkyou across Python (`data-pipeline/`), Go (`backend/`), and TypeScript (`apps/*`, `packages/*`). See [`docs/dev-guide.md`](../docs/dev-guide.md) for how contracts bind the system.

## Contents

| Path | Purpose |
|---|---|
| `forms.yaml` | Canonical feature dimensions, `role_shapes` defaults/applicability, `bundle_id_order`, textbook aliases, and hint label rules |
| `schemas/grammar-template.schema.json` | JSON Schema (Draft 2020-12) for hand-authored grammar templates |
| `schemas/filled-grammar.schema.json` | JSON Schema (Draft 2020-12) for `data-pipeline` output (pools, templates, expanded forms) |
| `conjugation/steps.yaml` | Maps `(role, shape, bundle)` to an ordered list of morphological steps |
| `conjugation/rules.yaml` | Declarative multi-step conjugation rules for all 21 N5 classes + intermediate classes |
| `conjugation/golden/*.csv` | Acceptance test tables (`verbs.csv`, `adjectives.csv`, `nouns_adverbs.csv`) |
| `openapi/quiz-api.v1.yaml` | OpenAPI 3.0.3 REST contract for `/v1/health`, `/v1/meta`, and `/v1/quizzes` |
| `examples/n5-templates.json` | Migrated N5 templates + `Vたほうがいい` example |
| `examples/filled-grammar-sample.json` | Sample filled-grammar output |
| `scripts/check_spec.py` | Validation script and reference conjugation interpreter |

## Validation

```sh
python3 spec/scripts/check_spec.py
# or
just spec-check
```
