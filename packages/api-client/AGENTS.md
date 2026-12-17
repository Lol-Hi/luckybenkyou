# API Client Package Agent Instructions

- **Owned by:** WP6.
- **Reads (do not edit):** `spec/openapi/`.
- **Invariants:**
  - Never hand-edit generated files in `src/gen/`. Regenerate from `spec/openapi/quiz-api.v1.yaml`.

## Skills Guidance

- **Coding standards:** [`coding-standards`](../../.agents/skills/coding-standards/SKILL.md) with TypeScript idioms in [`references/typescript.md`](../../.agents/skills/coding-standards/references/typescript.md) (excluding generated `src/gen/`).

## Documentation

- Read [`README.md`](README.md), [`apps/web/dev-guide.md`](../../apps/web/dev-guide.md), and [`apps/web/README.md#roadmap`](../../apps/web/README.md#roadmap) before starting work.
- Run [`.agents/skills/doc-gardening/SKILL.md`](../../.agents/skills/doc-gardening/SKILL.md) before finishing and verify with `just docs-check`.
- Never leave a finished item in the frontend roadmap or a stale export reference in docs.
