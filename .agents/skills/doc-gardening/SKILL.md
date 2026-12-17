---
name: doc-gardening
description: Keep LuckyBenkyou READMEs, dev-guides, roadmaps, and diagrams accurate and free of stale content on every increment or during full-repo audits.
---

# Doc Gardening

Run this skill after implementing a change and before `verification-before-completion`. Size each run to the scope of the change.

## Authority Delegation

- **Prose style & length limits:** Follow [`writing-clearly-and-concisely`](../writing-clearly-and-concisely/SKILL.md).
- **Diagrams:** Follow [`mermaid-diagrams`](../mermaid-diagrams/SKILL.md).

Do not duplicate those rules here.

## Document Map & Component Grouping

| Group | Full `README.md` + `dev-guide.md` | Short linking `README.md` (no roadmap) |
|---|---|---|
| Data pipeline | `data-pipeline/` | `supabase/` |
| Backend | `backend/` (incl. `internal/conjugation/`) | — |
| Frontend | `apps/web/` | `packages/api-client/`, `packages/quiz-core/`, `apps/mobile/` |
| Contracts | — | `spec/` |

Shared root docs: `README.md`, `docs/dev-guide.md`, `docs/data-model.md`, `docs/deployment.md`.

## Proportional Scope

- **Normal increment:** Inspect `git diff --stat main..HEAD` and update only affected component docs and shared docs.
- **Large or cross-cutting increment (or on request):** Run the **Full-Repo Audit Mode** (steps 4–6 across all docs).

## Increment Workflow (7 Steps)

1. **Scope:** Run `git diff --stat main..HEAD` and map changed paths to components and shared docs.
2. **Features:** Remove finished bullets from the component `README.md` `## Roadmap`. Add a row (`DP-XX`, `BE-XX`, or `FE-XX`) to that component's `dev-guide.md` **Implemented features** table. Update the README main features list (3–5 bullets) if primary.
3. **Explain:** Update affected `dev-guide.md` sections, `docs/data-model.md`, and Mermaid diagrams. Ensure every diagram uses `subgraph`/`box` grouping, wrapped labels, sequence activation bars, and bullet-point explanations.
4. **Prune:** Search docs for renamed or removed paths, symbols, commands, env vars, or endpoints. Fix or delete every stale match.
5. **Refactor:** Deduplicate repeated sections by keeping one canonical home and linking from others. Split any `dev-guide.md` over ~400 lines into a `dev-guide/` folder with one file per sub-component.
6. **Cross-links:** Keep root `README.md` `## Roadmap` entries (with stable anchor headings) aligned with component one-liners (`Item → [root roadmap](../README.md#anchor)`).
7. **Verify:** Run `just docs-check` (or check links, diagram wrapping, activation bars, bullet explanations, and prose limits manually). Tick the Docs checkbox in `.github/PULL_REQUEST_TEMPLATE.md`.

## Full-Repo Audit Mode

When requested or after major cross-cutting work, run steps 4–6 across `README.md`, `docs/`, and every component `README.md` and `dev-guide.md`.

## Templates

Use the templates in [`.agents/skills/doc-gardening/templates/`](templates/) when creating or restructuring docs:
- [Root README template](templates/root-readme.md)
- [Component README template](templates/component-readme.md)
- [Root Dev Guide template](templates/root-dev-guide.md)
- [Component Dev Guide template](templates/component-dev-guide.md)
