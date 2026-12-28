# Contributing Guide

## Pull Request & CI Workflow

`main` is protected and requires the **`ci-gate`** status check (defined in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) to pass on a Pull Request before merging.

### Maintainers & Agents (Branch → PR)

AI agents must follow the full planning, implementation, documentation, verification, and review workflow in [`AGENTS.md`](../AGENTS.md#5-stage-increment-lifecycle).

1. **Sync `main`:**
   ```sh
   git fetch origin
   git checkout main
   git pull --ff-only origin main
   ```
   If local `main` has diverged from `origin/main`, resolve that before branching.
2. **Create a lightweight branch:** `<type>/<short-slug>` (e.g. `feat/n4-templates`, `fix/blanker-choices`, `docs/pr-workflow`) or `wp<N>-<slug>`.
3. **Commit with [Conventional Commits](https://www.conventionalcommits.org/):**
   - `feat(scope): ...`
   - `fix(scope): ...`
   - `docs(scope): ...`
   - `chore(scope): ...`
   - `test(scope): ...`
4. **Verify locally** (`just spec-check`, `just docs-check`, plus affected component linters, typechecks, and tests).
5. **Push & open a review-ready PR targeting `main`:**
   ```sh
   git push -u origin <branch>
   gh pr create --base main
   ```
   Fill out [`.github/PULL_REQUEST_TEMPLATE.md`](../.github/PULL_REQUEST_TEMPLATE.md) completely. Agent work ends here so you can review the diff directly in GitHub.
6. **Merge via GitHub UI** once `ci-gate` and review pass, then delete the remote branch and sync local `main`.

### External Contributors (Fork → PR)

1. Fork `Lol-Hi/luckybenkyou` on GitHub and clone your fork.
2. Add upstream remote and sync `main` before branching:
   ```sh
   git remote add upstream https://github.com/Lol-Hi/luckybenkyou.git
   git fetch upstream
   git checkout main && git pull --ff-only upstream main
   ```
3. Create a feature branch, commit, verify locally, push to `origin`, and open a Pull Request against `Lol-Hi/luckybenkyou:main`.
4. `ci-gate` runs automatically on fork PRs without requiring repository secrets.

### Writing a Review-Ready PR Description

Every PR must give the reviewer everything needed to review in GitHub:
- **Summary (What & Why):** concise overview of the change and key design choices.
- **Review Guide:** per-file breakdown of each changed file's purpose and the specific logic, schema, API, or security invariants to inspect, plus an **Architecture / Flow Diagram** (Mermaid, per [`.agents/skills/mermaid-diagrams/SKILL.md`](../.agents/skills/mermaid-diagrams/SKILL.md)) whenever touching `supabase/migrations/`, `spec/schemas/`, `spec/openapi/`, `data-pipeline/src/`, `backend/{cmd,internal,db}/`, or `.github/workflows/` (or `Diagram: N/A — <reason>` for trivial edits; enforced and linted by `ci-docs`).
- **Verification:** exact commands run locally and observed results (plus anything deferred to Linux CI).
- **Risks, Prerequisites & Follow-ups:** migrations, new env vars/secrets, breaking changes, or deferred items.

### Required Status Check (`ci-gate`)

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs `dorny/paths-filter@v3` on every PR and push to `main`, executes affected component workflows (`spec`, `db`, `pipeline`, `backend`, `js`) plus `docs`, and gates merges on the single **`ci-gate`** job.

## Changing Shared Contracts (`spec/`)

`spec/` is the contract boundary between Python, Go, and TypeScript.
- Do not modify `spec/` alongside unrelated feature work.
- Propose non-trivial contract changes with a short ADR in `docs/adr/` first (see [ADR 0012](adr/0012-contract-change-process.md)).
- Whenever `spec/` changes, run `just spec-check` (or `python3 spec/scripts/check_spec.py`) and regenerate downstream code (`just gen`).

## Grammar Template Review Checklist

When adding or editing templates in `data-pipeline/templates/`:
1. Validate against `spec/schemas/grammar-template.schema.json`.
2. Ensure every quizzable particle is an explicit `Particle` slot (never hidden inside a word form).
3. Include at least two natural example sentences in the PR description demonstrating valid slot combinations.
4. Confirm `result.follows` points to the true syntactic head of the construction.
5. Verify pipeline golden tests and invariants pass without unexpected form-ID collisions.
