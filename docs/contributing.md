# Contributing Guide

## Branching & Commits

- Create a branch per task or work package: `wp<N>-<slug>` or `<type>/<short-slug>`.
- Use [Conventional Commits](https://www.conventionalcommits.org/):
  - `feat(scope): ...`
  - `fix(scope): ...`
  - `docs(scope): ...`
  - `chore(scope): ...`
  - `test(scope): ...`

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
