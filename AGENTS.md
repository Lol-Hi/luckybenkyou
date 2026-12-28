# Repository Agent Instructions

These rules apply to every AI agent working in `luckybenkyou`. Read this file alongside the `AGENTS.md` inside your target component before making changes.

## Workflow & Git Conventions

- **Branch naming:** `<type>/<short-slug>` (for example `feat/n4-templates`, `fix/blanker-choices`, `docs/pr-workflow`) or `wp<N>-<slug>`.
- **Commits:** Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat(spec): ...`, `fix(backend): ...`, `chore(repo): ...`).
- **Scope:** Only create or modify files inside the paths assigned to your work package or task.
- **Clean `main` and workspace:** Local `main` must strictly mirror `origin/main` with no local deviations or leftover uncommitted diffs (leave untracked `.tmp/` untouched).

### Mandatory Skill Activation Rule

Before entering any stage below, **read every required `SKILL.md` for that stage**—even on small patches, PR review follow-ups, or after context compaction. Whenever handing off work (plan to execution, or to a subagent), carry the required skill paths and rules explicitly in the handoff.

**Cross-Cutting Rules (Any Stage):**
- **Any bug, test failure, build error, or unexpected behavior:** Stop and follow [`.agents/skills/systematic-debugging/SKILL.md`](.agents/skills/systematic-debugging/SKILL.md) (Phase 1 root-cause investigation before any fix).
- **Any claim that a check, fix, or task passes:** Follow [`.agents/skills/verification-before-completion/SKILL.md`](.agents/skills/verification-before-completion/SKILL.md) (fresh command output after the final edit).

### 5-Stage Increment Lifecycle

*Stage numbers (`Stage 1`–`Stage 5`) and package tags (`WP0`–`WP8`) are for internal agent coordination only. In human-facing prose, PRs, and replies, always use descriptive names per [`.agents/skills/writing-clearly-and-concisely/SKILL.md`](.agents/skills/writing-clearly-and-concisely/SKILL.md).*

#### Stage 1: Plan

Triggers on `"plan this increment"` or before any non-trivial task:

1. Read root `AGENTS.md`, every affected component's `AGENTS.md`, and the README, applicable `## Roadmap`, and dev-guide listed in that component's `## Documentation` section.
2. Read and run [`.agents/skills/grill-me/SKILL.md`](.agents/skills/grill-me/SKILL.md) whenever any product, UX, schema, contract, or architecture decision is open. Skip only when zero open decisions remain, and state why in the plan.
3. Draft a human-readable plan following [`.agents/skills/writing-clearly-and-concisely/SKILL.md`](.agents/skills/writing-clearly-and-concisely/SKILL.md). Explain high-level goals and the purpose of each step in plain English before technical identifiers, and end with a compact `Required Skills & Verification Gate` handoff footer listing target `AGENTS.md`, Stage 2 skills/references, Stage 3 docs, and Stage 4 checks.
4. Dispatch an independent read-only review via [`.agents/skills/critical-adversarial-review/SKILL.md`](.agents/skills/critical-adversarial-review/SKILL.md) against the raw plan and codebase, fold valid findings in, summarize what it caught, and wait for user approval.

#### Stage 2: Implement

Triggers on `"implement this plan"`, feature work, or bug fixes:

1. Sync `main` (`git fetch origin && git checkout main && git pull --ff-only origin main`; local `main` must strictly mirror `origin/main` with no deviations) and work on a dedicated `<type>/<short-slug>` branch. Never commit or push directly to `main`. For bug-fix tasks, complete `systematic-debugging` Phase 1 before editing.
2. Read every required skill for the affected component(s) before editing:
   - **Handwritten `Python`, `Go`, or `TypeScript` code:** [`.agents/skills/coding-standards/SKILL.md`](.agents/skills/coding-standards/SKILL.md) + matching language reference (`references/python.md`, `references/go.md`, or `references/typescript.md`), and [`.agents/skills/code-documentation/SKILL.md`](.agents/skills/code-documentation/SKILL.md) + matching language reference.
   - **`data-pipeline/` & `backend/`:** Component `test-driven-development/SKILL.md` (and `writing-good-tests.md`) — Red-Green-Refactor for production logic and bug fixes (excluding generated code, config, and behavior-preserving refactors already covered by green tests).
   - **`apps/web/`, `apps/mobile/`, & `packages/quiz-core/`:** [`.agents/skills/ux-writing-and-heuristics/SKILL.md`](.agents/skills/ux-writing-and-heuristics/SKILL.md) (+ `references/patterns.md`), plus installed authorities (`modern-web-guidance` + `chrome-devtools` on web; **Expo** plugin on mobile).
   - **`supabase/`:** Installed **Supabase** plugin (`supabase`, `supabase-postgres-best-practices`); verify via `supabase db reset` and `supabase/tests/verify_schema.sql` (no code-TDD on SQL migrations).
3. Before leaving Stage 2, run the self-review passes from `coding-standards`, `code-documentation`, and (when touching UI, learner-facing copy, labels, or validation in `apps/web/`, `apps/mobile/`, or `packages/quiz-core/`) `ux-writing-and-heuristics`, plus each affected component's Dead-Code Purge Plan.

#### Stage 3: Document

Runs before opening a PR and on any doc-touching edit. Read and apply all four documentation skills together:

- [`.agents/skills/doc-gardening/SKILL.md`](.agents/skills/doc-gardening/SKILL.md) — scope from `git diff --stat main`, update READMEs, roadmaps, feature logs, and prune stale references.
- [`.agents/skills/doc-fidelity/SKILL.md`](.agents/skills/doc-fidelity/SKILL.md) — trace actual source files line-by-line; zero falsified flows.
- [`.agents/skills/writing-clearly-and-concisely/SKILL.md`](.agents/skills/writing-clearly-and-concisely/SKILL.md) — audit every added or edited sentence for plain, high-level English, descriptive names without internal tags, and length limits.
- [`.agents/skills/mermaid-diagrams/SKILL.md`](.agents/skills/mermaid-diagrams/SKILL.md) — apply whenever creating or updating diagrams.

#### Stage 4: Verify & Open PR

1. Run `just spec-check`, `just docs-check`, and all affected component linters, typechecks, dead-code checks, and tests fresh per `verification-before-completion`. Capture focused UI screenshots for visual UI PRs.
2. Dispatch a separate read-only subagent running [`.agents/skills/critical-adversarial-review/SKILL.md`](.agents/skills/critical-adversarial-review/SKILL.md) ([`references/review-contract.md`](.agents/skills/critical-adversarial-review/references/review-contract.md)) with required behavior, full branch diff against `origin/main` (committed or staged/working-tree diff ignoring `.tmp/`, with no stray uncommitted diffs), and screenshots—without a persuasive author summary. Required by default for code, schema, contract, CI, or workflow PRs; skip only for strictly trivial edits (typos, formatting, or comment-only tweaks).
3. If review findings trigger edits, apply fixes (including Stage 3 doc updates if behavior changed), re-run fresh verification (`verification-before-completion`), and re-verify the fixed findings on the new revision.
4. Commit cleanly, draft the PR description following [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md) using `writing-clearly-and-concisely`, `doc-fidelity`, and `mermaid-diagrams` (concise *what & why*, file-by-file **Review Guide**, Mermaid diagram for structural PRs unless `Diagram: N/A — <reason>`, UI screenshots via `gh --attach` for visual changes, exact verification evidence, risks/follow-ups), push (`git push -u origin <branch>`), open a PR targeting `main` (`gh pr create --base main`), and **STOP** (never self-merge; if an interactive SSH passphrase blocks `git push`, commit locally and provide exact `git push` + `gh pr create` commands).

#### Stage 5: Address PR Review Comments

1. Re-read every skill matching the comment before editing (code/tests → Stage 2 skills; bugs/CI failures → `systematic-debugging`; docs/PR → Stage 3 skills; diagrams → `mermaid-diagrams` + `doc-fidelity`).
2. Audit the whole diff for recurring patterns rather than patching only the single commented line.
3. If code, schema, contract, or UI behavior changed, re-run Stage 3 and update the PR Review Guide, diagram, and screenshots.
4. Re-verify fresh (`verification-before-completion`), commit, push to the PR branch, reply to each review comment with the commit SHA, and wait for human approval.

## Branch & Port Isolation Policy

- Use `git worktree` **only** for self-contained or offline tasks (such as pure Go conjugation work) that do not spin up competing Docker containers or local dev servers.
- Never run two local Supabase Docker stacks, Go API servers, or Vite/Metro dev servers concurrently on default ports. Coordinate or tear down local stacks (`supabase stop`) before switching work packages.

## Folder Ownership Map

| Work Package | Owns | Reads (do not edit) |
|---|---|---|
| **WP0** Foundation | Root files, `docs/`, `.github/` (skeletons), `justfile` | — |
| **WP1** Contracts | `spec/` | `data-pipeline/templates/` |
| **WP2** Database | `supabase/`, `docs/data-model.md`, `.github/workflows/ci-db.yml` | `spec/` |
| **WP3** Data Pipeline | `data-pipeline/`, `.github/workflows/{ci-pipeline,pipeline-refresh}.yml` | `spec/`, `supabase/migrations/` |
| **WP4** Conjugation Engine | `backend/internal/conjugation/`, conjugation codegen | `spec/conjugation/`, `spec/forms.yaml` |
| **WP5** Quiz Service | `backend/` (except `internal/conjugation/`), `.github/workflows/ci-backend.yml` | `spec/`, `supabase/migrations/` |
| **WP6** Web & JS Packages | `apps/web/`, `packages/api-client/`, `packages/quiz-core/`, `packages/sketch-kit/`, `.github/workflows/ci-js.yml` | `spec/openapi/` |
| **WP7** Deploy | Deploy workflows, hosting config, hosting ADR | All |
| **WP8** Mobile | `apps/mobile/` | `packages/*`, `spec/openapi/` |

## Core Invariants

1. **Contracts in `spec/` are read-only outside WP1.** If you need a contract change, draft a proposal in `docs/adr/` per [ADR 0012](docs/adr/0012-contract-change-process.md) and stop rather than modifying `spec/` directly.
2. **Generated code is committed; generated data is never committed.**
   - Committed (drift-checked in CI): `backend/internal/api/gen`, `backend/internal/conjugation/rules_gen.go`, `backend/internal/store`, `packages/api-client/src/gen`. Never hand-edit generated files.
   - Gitignored: `data-pipeline/data/*` (except `.gitkeep`) per [ADR 0009](docs/adr/0009-generated-data-out-of-git.md).
3. **Never write tests that hit the live network** (e.g. OpenJLPT on GitHub). Use frozen fixtures.
4. **Update both `README.md` and `AGENTS.md`** in your owned component before finishing a work package.

## Global Agent Skills (`.agents/skills/`)

| Skill | Workflow Stage | When to Use |
|---|---|---|
| [`grill-me`](.agents/skills/grill-me/SKILL.md) | Stage 1 | Stress-testing a plan, spec, or design tree with the user before implementation |
| [`critical-adversarial-review`](.agents/skills/critical-adversarial-review/SKILL.md) | Stage 1, Stage 4 | Independent read-only review of plans, contracts, or diffs |
| [`systematic-debugging`](.agents/skills/systematic-debugging/SKILL.md) | Any stage (on failure) | Any bug, test failure, or unexpected behavior before attempting fixes |
| [`verification-before-completion`](.agents/skills/verification-before-completion/SKILL.md) | Any stage (before claims) | Always before claiming any task, build, lint, or test suite passes |
| [`writing-clearly-and-concisely`](.agents/skills/writing-clearly-and-concisely/SKILL.md) | Stage 1, Stage 3, Stage 4, Stage 5 | Writing or editing plans, documentation, READMEs, guides, or PR descriptions |
| [`mermaid-diagrams`](.agents/skills/mermaid-diagrams/SKILL.md) | Stage 3, Stage 4, Stage 5 | Creating or updating architecture, sequence, class, ER, or state diagrams |
| [`doc-fidelity`](.agents/skills/doc-fidelity/SKILL.md) | Stage 3, Stage 4, Stage 5 | Verifying dev-guides, PR diagrams, and Review Guides match actual source code |
| [`doc-gardening`](.agents/skills/doc-gardening/SKILL.md) | Stage 3, Stage 5 | Updating docs, roadmaps, and feature logs on every increment or repo audit |
| [`coding-standards`](.agents/skills/coding-standards/SKILL.md) | Stage 2, Stage 5 | Enforcing KISS, YAGNI, SLAP, happy-path control flow, and language idioms |
| [`code-documentation`](.agents/skills/code-documentation/SKILL.md) | Stage 2, Stage 5 | Writing human-readable docstrings and doc comments for Python, Go, and TypeScript |
| [`ux-writing-and-heuristics`](.agents/skills/ux-writing-and-heuristics/SKILL.md) | Stage 2, Stage 5 | Writing or reviewing UI copy, selection flows, form validation, and error states |

*Component-scoped TDD (`test-driven-development`) is checked into `data-pipeline/.agents/skills/` and `backend/.agents/skills/` for Stage 2 deterministic pipeline and backend logic.*

## Skill Hygiene & Conflict-Avoidance Policy

Before downloading, activating, or recommending any additional skill for a component:
1. **One authority per concern:** Never adopt two skills governing the same language style guide, package manager, or browser-automation runner.
2. **Use installed plugins first:** Prefer already-installed Antigravity plugins (**Supabase**, **Expo**, `modern-web-guidance`, `chrome-devtools`) over external downloads.
3. **Audit `SKILL.md` before adopting:** Check language/framework fit (e.g. Node/TS vs. Python, Vite SPA vs. Next.js RSC), context footprint, and any references to external skills or tools not present in this environment.
4. **Precedence tie-breaker:** `spec/` & `docs/adr/` > component `AGENTS.md` > first-party plugin/tool skill > community skill.

## Component Guides

- [`spec/AGENTS.md`](spec/AGENTS.md)
- [`supabase/AGENTS.md`](supabase/AGENTS.md)
- [`data-pipeline/AGENTS.md`](data-pipeline/AGENTS.md)
- [`backend/AGENTS.md`](backend/AGENTS.md)
- [`apps/web/AGENTS.md`](apps/web/AGENTS.md)
- [`apps/mobile/AGENTS.md`](apps/mobile/AGENTS.md)
- [`packages/api-client/AGENTS.md`](packages/api-client/AGENTS.md)
- [`packages/quiz-core/AGENTS.md`](packages/quiz-core/AGENTS.md)
- [`packages/sketch-kit/AGENTS.md`](packages/sketch-kit/AGENTS.md)
