# Data Pipeline Agent Instructions

- **Owned by:** WP3 (Data Pipeline), plus `.github/workflows/ci-pipeline.yml` and `.github/workflows/pipeline-refresh.yml`.
- **Reads (do not edit):** `spec/`, `supabase/migrations/`.
- **Invariants:**
  - Never commit generated files under `data-pipeline/data/` (ADR 0009); keep only `data-pipeline/data/.gitkeep` tracked.
  - Keep version-controlled configuration files (such as `config/wn_noun_anchor_map.json`, `config/noun_semantic_overrides.json`, `config/wn_verb_anchor_map.json`, and `config/verb_collocation_overrides.json`) under `data-pipeline/config/`, never inside `data-pipeline/data/`.
  - Unit and golden tests must never make live HTTP requests or download WordNet lexicons; use frozen fixtures (`tests/fixtures/`).
  - Validate every template and output bundle against `spec/forms.yaml`, `spec/conjugation/rules.yaml`, and `spec/schemas/*.schema.json`.
  - Enforce PEP 257 / Google-style docstrings via Ruff `D` rules in `src/` (`tests/` is exempted).
  - Use `uv`, `pytest`, `ruff`, `pyright`, and `vulture` as documented below.

## Exact Verification Commands

```bash
cd data-pipeline
uv sync
uv run ruff check .
uv run ruff check --select F401,F841
uv run pyright
uv run vulture src/ --min-confidence 80
uv run pytest tests/unit tests/golden -v
PIPELINE_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres uv run pytest tests/integration -v
```

## CLI Entrypoint

```bash
uv run pipeline fetch|build|validate|load|diff|promote|all --levels N5
```

## Skills Guidance

Load these automatically in [Stage 2](../AGENTS.md#stage-2-implement):

- **Coding standards:** [`coding-standards`](../.agents/skills/coding-standards/SKILL.md) with Python idioms in [`references/python.md`](../.agents/skills/coding-standards/references/python.md).
- **Code documentation:** [`code-documentation`](../.agents/skills/code-documentation/SKILL.md) with Python docstring rules in [`references/python.md`](../.agents/skills/code-documentation/references/python.md).
- **Scoped skill installed:** [`test-driven-development`](.agents/skills/test-driven-development/SKILL.md) (plus [`writing-good-tests.md`](.agents/skills/test-driven-development/writing-good-tests.md)) — use Red-Green-Refactor for production logic and bug fixes (excluding generated code, config, and behavior-preserving refactors already covered by green tests).
- **Recommended tooling skill (optional):** `astral-sh/agent-plugins` (`uv` and `ruff` skills **only**).
  - **Skip `ty`:** This component standardizes on `pyright`.
  - **Anti-overlap warning:** Do **not** stack `trailofbits/skills` (`modern-python`) alongside `astral-sh/agent-plugins`, as both govern `uv`/`ruff` with conflicting formatting/scaffolding opinions.

## Dead-Code Purge Plan

Before completing any pipeline feature or refactor:
1. Establish a green baseline: `uv run pytest`.
2. Identify unused imports, variables, and dead functions:
   - `uv run ruff check --select F401,F841`
   - `uv run vulture src/ --min-confidence 80`
3. Remove confirmed dead code.
4. Re-run `uv run pytest`, `uv run ruff check .`, and `uv run pyright` to verify everything stays green.

## Documentation

- Read [`README.md`](README.md#roadmap) and [`docs/dev-guides/data-pipeline.md`](../docs/dev-guides/data-pipeline.md) before starting work.
- Follow [Stage 3: Document](../AGENTS.md#stage-3-document) (`doc-gardening`, `doc-fidelity`, `writing-clearly-and-concisely`, and `mermaid-diagrams`) before finishing and verify with `just docs-check`.
- Never leave a finished item in `README.md#roadmap` or a stale reference in docs.
