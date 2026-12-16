# Data Pipeline Agent Instructions

- **Owned by:** WP3 (Data Pipeline), plus `.github/workflows/ci-pipeline.yml` and `.github/workflows/pipeline-refresh.yml`.
- **Reads (do not edit):** `spec/`, `supabase/migrations/`.
- **Invariants:**
  - Never commit generated files under `data-pipeline/data/` (ADR 0009).
  - Unit and golden tests must never make live HTTP requests; use frozen OpenJLPT fixtures.
  - Validate every template and output bundle against `spec/forms.yaml` and `spec/schemas/`.
  - Update this file and `data-pipeline/README.md` with exact `uv` / `pytest` / `ruff` / `pyright` commands during WP3.

## Skills Guidance

- **Scoped skill installed:** [`test-driven-development`](.agents/skills/test-driven-development/SKILL.md) — use Red-Green-Refactor for slot expansion, pool building, matching, sibling detection, and loader logic.
- **Recommended tooling skill (optional):** `astral-sh/agent-plugins` (`uv` and `ruff` skills **only**).
  - **Skip `ty`:** WP3 standardizes on `pyright`; verify any type checker handles Pydantic v2 `Literal` and `TypeAdapter` cleanly.
  - **Anti-overlap warning:** Do **not** stack `trailofbits/skills` (`modern-python`) alongside `astral-sh/agent-plugins`, as both govern `uv`/`ruff` with conflicting formatting/scaffolding opinions.

## Dead-Code Purge Plan

Before marking WP3 complete (or after refactoring `scripts/` into `src/`):
1. Establish a green baseline: `uv run pytest`.
2. Identify unused imports, variables, and dead functions:
   - `uv run ruff check --select F401,F841`
   - `uv run vulture src/ --min-confidence 80` (whitelist CLI entrypoints, Pydantic models/validators, and pytest fixtures so they are not falsely flagged).
3. Remove confirmed dead code (including retiring superseded prototype code only once `src/` fully replaces it).
4. Re-run `uv run pytest`, `uv run ruff check .`, and `uv run pyright` to verify everything stays green.
