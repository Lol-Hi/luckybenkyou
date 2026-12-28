# API Client Package Agent Instructions

- **Owned by:** WP6.
- **Reads (do not edit):** `spec/openapi/`.
- **Invariants:**
  - Never hand-edit generated files in `src/gen/`. Regenerate from `spec/openapi/quiz-api.v1.yaml`.

## Commands

- Regenerate API client types: `pnpm --filter @luckybenkyou/api-client gen`
- Lint, typecheck, and build: `pnpm --filter @luckybenkyou/api-client lint`, `pnpm --filter @luckybenkyou/api-client typecheck`, `pnpm --filter @luckybenkyou/api-client build`
- Dead-code check: `pnpm --filter @luckybenkyou/web run knip`

## Skills Guidance

Load these automatically in [Stage 2](../../AGENTS.md#stage-2-implement):

- **Coding standards:** [`coding-standards`](../../.agents/skills/coding-standards/SKILL.md) with TypeScript idioms in [`references/typescript.md`](../../.agents/skills/coding-standards/references/typescript.md) (excluding generated `src/gen/`).
- **Code documentation:** [`code-documentation`](../../.agents/skills/code-documentation/SKILL.md) with TSDoc/JSDoc rules in [`references/typescript.md`](../../.agents/skills/code-documentation/references/typescript.md) (excluding generated `src/gen/`).

## Dead-Code Purge Plan

Before completing any change in `packages/api-client/`:
1. Run `pnpm --filter @luckybenkyou/web run knip`.
2. Remove confirmed unused handwritten exports or dependencies (never edit generated `src/gen/`).
3. Re-run `lint`, `typecheck`, and `build`.

## Documentation

- Read [`README.md`](README.md), [`docs/dev-guides/apps.md`](../../docs/dev-guides/apps.md), and [`apps/README.md#roadmap`](../../apps/README.md#roadmap) before starting work.
- Follow [Stage 3: Document](../../AGENTS.md#stage-3-document) (`doc-gardening`, `doc-fidelity`, `writing-clearly-and-concisely`, and `mermaid-diagrams`) before finishing and verify with `just docs-check`.
- Never leave a finished item in the frontend roadmap or a stale export reference in docs.
