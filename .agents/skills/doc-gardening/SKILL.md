---
name: doc-gardening
description: Keep LuckyBenkyou READMEs, dev-guides, roadmaps, and diagrams accurate and free of stale content on every increment or during full-repo audits.
---

# Doc Gardening

Run this skill after implementing a change and before `verification-before-completion`. Size each run to the scope of the change.

## Authority Delegation

- **Code accuracy:** Follow [`doc-fidelity`](../doc-fidelity/SKILL.md).
- **Prose style & length limits:** Follow [`writing-clearly-and-concisely`](../writing-clearly-and-concisely/SKILL.md).
- **Diagrams:** Follow [`mermaid-diagrams`](../mermaid-diagrams/SKILL.md).

Do not duplicate those rules here.

## Document Map & Component Grouping

| Group | `README.md` + `docs/dev-guides/*.md` | Short linking `README.md` (no roadmap) |
|---|---|---|
| Data pipeline | `data-pipeline/` | `supabase/` |
| Backend | `backend/` (incl. `internal/conjugation/`) | — |
| Frontend | `apps/` | `apps/web/`, `apps/mobile/`, `packages/api-client/`, `packages/quiz-core/`, `packages/sketch-kit/` |
| Contracts | — | `spec/` |

Shared root docs: `README.md`, `docs/dev-guide.md`, `docs/data-model.md`, `docs/deployment.md`.

## Proportional Scope

- **Normal increment:** Inspect `git diff --stat main` and update only affected component docs and shared docs.
- **Large or cross-cutting increment (or on request):** Run the **Full-Repo Audit Mode** (steps 4–6 across all docs).

## Increment Workflow (7 Steps)

1. **Scope:** Run `git diff --stat main` and map changed paths to components and shared docs.
2. **Features:** Remove finished bullets from `README.md` `## Roadmap`. Add a row (`DP-XX`, `BE-XX`, or `FE-XX`) to `docs/dev-guides/<component>.md`. Update the README main features list (3–5 bullets) if primary.
3. **Explain:** Read [`writing-clearly-and-concisely`](../writing-clearly-and-concisely/SKILL.md), trace orchestrator code per `doc-fidelity`, and update affected guides and diagrams. Focus prose on roles and interactions rather than styling tokens or symbol lists.
4. **Prune:** Search docs for renamed or removed paths, symbols, commands, env vars, or endpoints. Fix or delete every stale match.
5. **Refactor:** Deduplicate repeated sections by keeping one canonical home and linking from others. Split a `dev-guide.md` into a `dev-guide/` folder only when requested.
6. **Cross-links:** Keep root `README.md` `## Roadmap` entries (with stable anchor headings) aligned with component one-liners (`Item → [root roadmap](../README.md#anchor)`).
7. **Verify:** Confirm new prose omits hex colors, layout sizes, and widget lists. Run `just docs-check` and tick the Docs checkbox in `.github/PULL_REQUEST_TEMPLATE.md`.

## Full-Repo Audit Mode

When requested or after major cross-cutting work, run steps 4–6 across `README.md`, `docs/`, and every component `README.md`.

## Templates

Use the templates in [`.agents/skills/doc-gardening/templates/`](templates/) when creating or restructuring docs:
- [Root README template](templates/root-readme.md)
- [Component README template](templates/component-readme.md)
- [Root Dev Guide template](templates/root-dev-guide.md)
- [Component Dev Guide template](templates/component-dev-guide.md)
