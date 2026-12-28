# Spec Agent Instructions

- **Owned by:** WP1 (Contracts).
- **Read-only for:** WP2–WP8. Outside WP1, never edit files under `spec/`; propose changes via an ADR draft in `docs/adr/` per [ADR 0012](../docs/adr/0012-contract-change-process.md).
- **Validation command:** `/usr/bin/python3 spec/scripts/check_spec.py` (or `just spec-check`).
- **Invariants:**
  - `check_spec.py` must pass with exit code 0 before any commit touching `spec/`.
  - `conjugation/rules.yaml` and `conjugation/steps.yaml` must pass 100% of rows in `conjugation/golden/*.csv`.
  - Every example in `examples/` must conform to `forms.yaml` and `schemas/*.schema.json`.
  - `openapi/quiz-api.v1.yaml` must remain valid OpenAPI 3.0.3 with all `$ref` pointers resolvable.

## Skills Guidance

Load these automatically in [Stage 2](../AGENTS.md#stage-2-implement) when editing Python scripts under `spec/scripts/`:

- **Coding standards:** [`coding-standards`](../.agents/skills/coding-standards/SKILL.md) with Python idioms in [`references/python.md`](../.agents/skills/coding-standards/references/python.md).
- **Code documentation:** [`code-documentation`](../.agents/skills/code-documentation/SKILL.md) with Python docstring rules in [`references/python.md`](../.agents/skills/code-documentation/references/python.md).
- Contract YAML and JSON files under `spec/` are governed by the invariants above and `just spec-check`.

## Documentation

- Read [`README.md`](README.md) and [`docs/dev-guide.md`](../docs/dev-guide.md) before starting work.
- Follow [Stage 3: Document](../AGENTS.md#stage-3-document) (`doc-gardening`, `doc-fidelity`, `writing-clearly-and-concisely`, and `mermaid-diagrams`) before finishing and verify with `just docs-check`.
- Never leave a stale contract path or command reference in docs.
