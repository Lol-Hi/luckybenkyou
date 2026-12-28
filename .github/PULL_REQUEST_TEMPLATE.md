## Summary (What & Why)
- <!-- Concise bullets explaining the goal, behavior change, and key design choices (link any ADR). -->

## Review Guide (Key Files & Focus Areas)
| File / Area | Purpose of Change | Logic & Invariants to Check |
|---|---|---|
| <!-- `path/to/file` --> | <!-- Why this file changed --> | <!-- Specific logic, edge cases, schema, API, or security invariants to inspect --> |

### Screenshots (UI changes)
<!-- For user-visible frontend PRs, capture 1–4 focused PNGs from deterministic mock/demo runs into `/tmp/luckybenkyou-pr-shots/` (never commit PNGs to Git) and attach inline via `gh pr create --attach` / `gh pr edit --attach`. Otherwise replace with: N/A — no visual UI change. -->

### Architecture / Flow Diagram (Mermaid)
<!-- Required by default for PRs touching `supabase/migrations/`, `spec/schemas/`, `spec/openapi/`, `data-pipeline/src/`, `backend/{cmd,internal,db}/`, or `.github/workflows/`. Use `erDiagram` (schema), `flowchart LR`/`TD` (pipeline/CI/cross-component flow), `sequenceDiagram` (request/snapshot lifecycle), `classDiagram` (domain models), or `stateDiagram-v2` (state machines) per `.agents/skills/mermaid-diagrams/SKILL.md` with an italicized caption and concise bullet walkthrough. For genuinely trivial changes (typos, lint fixes, or unit-test-only edits), replace with: Diagram: N/A — <reason> -->

## Verification
- <!-- Exact commands run locally and observed results (pass counts, exit codes). Note anything deferred to Linux CI. -->

## Risks, Prerequisites & Follow-ups
- <!-- Migrations, new secrets/env vars, breaking changes, rollback notes, or "None". -->

## Checklist
- [ ] Branched from an up-to-date `main` (synced cleanly with `origin/main`)
- [ ] Changes stay within component ownership boundaries (see `AGENTS.md`)
- [ ] `spec/` was not modified outside a contract PR ([ADR 0012](docs/adr/0012-contract-change-process.md))
- [ ] Generated code (`backend/internal/{api/gen,conjugation/rules_gen.go,store}`, `packages/api-client/src/gen`) is up to date if applicable
- [ ] If modifying `data-pipeline/templates/`, the Grammar Template checklist in `docs/contributing.md` is satisfied
- [ ] Coding standards, code documentation, and applicable component skills (TDD, UX writing, or platform plugins) applied and dead code cleaned up
- [ ] Docs updated via `doc-gardening`, verified against code per `doc-fidelity`, and written in plain English per `writing-clearly-and-concisely` (or `Docs: N/A — <reason>`)
- [ ] Verification commands ran fresh per `verification-before-completion`, and an independent `critical-adversarial-review` checked non-trivial diffs
- [ ] Review Guide explains each key file's purpose and logic to inspect, and includes an Architecture / Flow Mermaid diagram for schema, pipeline, backend, contract, or CI changes (or `Diagram: N/A — <reason>`)
- [ ] Relevant UI screenshots attached via `gh --attach` for visual changes (or `N/A — no visual UI change`)
