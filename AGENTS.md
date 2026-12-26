# Repository Agent Instructions

These rules apply to every AI agent working in `luckybenkyou`. Read this file alongside the `AGENTS.md` inside your target component before making changes.

## Workflow & Git Conventions

- **Branch naming:** `<type>/<short-slug>` (for example `feat/n4-templates`, `fix/blanker-choices`, `docs/pr-workflow`) or `wp<N>-<slug>`.
- **Commits:** Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat(spec): ...`, `fix(backend): ...`, `chore(repo): ...`).
- **Scope:** Only create or modify files inside the paths assigned to your work package or task.

### Default Increment Workflow (Mandatory)

1. **Sync `main` first:** Before starting any increment that branches from `main`, run `git fetch origin`, verify local `main` is up to date with `origin/main` (`git checkout main && git pull --ff-only origin main`), and stop to resolve if local `main` has diverged.
2. **Work on a dedicated branch:** Never commit directly to `main` and never run `git push origin main`. Keep each branch scoped to one lightweight increment.
3. **Update documentation (`doc-gardening`):** Run [`.agents/skills/doc-gardening/SKILL.md`](.agents/skills/doc-gardening/SKILL.md) alongside [`.agents/skills/writing-clearly-and-concisely/SKILL.md`](.agents/skills/writing-clearly-and-concisely/SKILL.md) scoped to your diff—remove finished roadmap items, update feature logs and diagrams, keep UI/architecture notes high-level, and prune stale references.
4. **Verify locally before pushing:** Run `just spec-check`, `just docs-check`, and all relevant component linters, typechecks, and tests (see `.agents/skills/verification-before-completion/SKILL.md`).
5. **Open a review-ready PR and stop:** Push your branch (`git push -u origin <branch>`) and open a Pull Request targeting `main` (`gh pr create --base main`) following [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md).
   - **Never self-merge to `main`:** Agent work ends once the PR is open and ready for human code review (or, if an interactive SSH passphrase blocks `git push`, once the branch is cleanly committed locally and the exact `git push` + `gh pr create` commands with the full PR description are provided to the user).
   - **Review clarity:** Every PR description must be structured so the reviewer can review directly in GitHub without hunting for context:
     - Concise *what & why* (following `writing-clearly-and-concisely`).
     - A descriptive file-by-file **Review Guide** stating the purpose of changes in each mentioned file and the exact logic, schema, API, or security invariants to inspect.
     - A GitHub-compatible **Mermaid diagram** (following `mermaid-diagrams`, with italicized caption and bullet walkthrough) is **required by default** for any PR touching `supabase/migrations/`, `spec/schemas/`, `spec/openapi/`, `data-pipeline/src/`, `backend/{cmd,internal,db}/`, or `.github/workflows/`, unless explicitly justified with `Diagram: N/A — <reason>` (enforced by `scripts/check_docs.py` in `ci-docs`).
     - Focused **UI screenshots** for user-visible frontend PRs, captured from deterministic mock/demo runs and attached via `gh pr create --attach` / `gh pr edit --attach` (never committing PNGs to Git; see [`apps/web/AGENTS.md`](apps/web/AGENTS.md) and [`apps/mobile/AGENTS.md`](apps/mobile/AGENTS.md)).
     - Exact verification evidence and risks, prerequisites, or follow-ups.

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
| **WP6** Web & JS Packages | `apps/web/`, `packages/api-client/`, `packages/quiz-core/`, `.github/workflows/ci-js.yml` | `spec/openapi/` |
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

| Skill | When to Use |
|---|---|
| [`grill-me`](.agents/skills/grill-me/SKILL.md) | Stress-testing a plan, spec, or design tree with the user before implementation |
| [`critical-adversarial-review`](.agents/skills/critical-adversarial-review/SKILL.md) | Independent read-only review of plans, contracts, or diffs (`BASE..HEAD`) |
| [`systematic-debugging`](.agents/skills/systematic-debugging/SKILL.md) | Any bug, test failure, or unexpected behavior before attempting fixes |
| [`verification-before-completion`](.agents/skills/verification-before-completion/SKILL.md) | Always before claiming any task, build, lint, or test suite passes |
| [`writing-clearly-and-concisely`](.agents/skills/writing-clearly-and-concisely/SKILL.md) | Writing or editing documentation, READMEs, guides, or PR descriptions |
| [`mermaid-diagrams`](.agents/skills/mermaid-diagrams/SKILL.md) | Creating or updating architecture, sequence, class, ER, or state diagrams |
| [`doc-fidelity`](.agents/skills/doc-fidelity/SKILL.md) | Verifying dev-guides and diagrams match actual source code 100% without falsified flows |
| [`doc-gardening`](.agents/skills/doc-gardening/SKILL.md) | Updating docs, roadmaps, and feature logs on every increment or repo audit |
| [`coding-standards`](.agents/skills/coding-standards/SKILL.md) | Enforcing KISS, YAGNI, SLAP, happy-path control flow, and language idioms |
| [`code-documentation`](.agents/skills/code-documentation/SKILL.md) | Writing human-readable docstrings and doc comments for Python, Go, and TypeScript |
| [`ux-writing-and-heuristics`](.agents/skills/ux-writing-and-heuristics/SKILL.md) | Writing or reviewing UI copy, selection flows, form validation, and error states |

*Component-scoped TDD (`test-driven-development`) is checked into `data-pipeline/.agents/skills/` and `backend/.agents/skills/` for deterministic pipeline and backend logic only.*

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
