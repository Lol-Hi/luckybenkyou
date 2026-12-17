# API Client Package Agent Instructions

- **Owned by:** WP6.
- **Reads (do not edit):** `spec/openapi/`.
- **Invariants:**
  - Never hand-edit generated files in `src/gen/`. Regenerate from `spec/openapi/quiz-api.v1.yaml`.

## Documentation

- Read [`README.md`](README.md), [`apps/web/dev-guide.md`](../../apps/web/dev-guide.md), and [`apps/web/README.md#roadmap`](../../apps/web/README.md#roadmap) before starting work.
- Run [`.agents/skills/doc-gardening/SKILL.md`](../../.agents/skills/doc-gardening/SKILL.md) before finishing and verify with `just docs-check`.
- Never leave a finished item in the frontend roadmap or a stale export reference in docs.
