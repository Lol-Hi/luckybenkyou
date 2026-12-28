# Quiz Core Package Agent Instructions

- **Owned by:** WP6.
- **Invariants:**
  - Keep pure TypeScript with zero DOM or React Native dependencies so both `apps/web` and `apps/mobile` can import it cleanly.
  - Both `apps/web` and `apps/mobile` depend on `packages/quiz-core` for shared labels, count bounds, attribution, and session selectors. Keep export changes backward-compatible or coordinate updates across both apps.

## Commands

- Lint, typecheck, test, and build: `pnpm --filter @luckybenkyou/quiz-core lint`, `pnpm --filter @luckybenkyou/quiz-core typecheck`, `pnpm --filter @luckybenkyou/quiz-core test`, `pnpm --filter @luckybenkyou/quiz-core build`
- Dead-code check: `pnpm --filter @luckybenkyou/web run knip`

## Skills Guidance

Load these automatically in [Stage 2](../../AGENTS.md#stage-2-implement):

- **Coding standards:** [`coding-standards`](../../.agents/skills/coding-standards/SKILL.md) with TypeScript idioms in [`references/typescript.md`](../../.agents/skills/coding-standards/references/typescript.md).
- **Code documentation:** [`code-documentation`](../../.agents/skills/code-documentation/SKILL.md) with TSDoc/JSDoc rules in [`references/typescript.md`](../../.agents/skills/code-documentation/references/typescript.md).
- **UX writing & usability:** [`ux-writing-and-heuristics`](../../.agents/skills/ux-writing-and-heuristics/SKILL.md) with [`references/patterns.md`](../../.agents/skills/ux-writing-and-heuristics/references/patterns.md) for shared learner-facing labels, count bounds copy, and validation wording.

## Dead-Code Purge Plan

Before completing any change in `packages/quiz-core/`:
1. Establish a green baseline: `pnpm --filter @luckybenkyou/quiz-core test` and `pnpm --filter @luckybenkyou/quiz-core typecheck`.
2. Run `pnpm --filter @luckybenkyou/web run knip`.
3. Remove confirmed unused exports, files, or dependencies, then re-run `lint`, `typecheck`, `test`, and `build`.

## Documentation

- Read [`README.md`](README.md), [`docs/dev-guides/apps.md`](../../docs/dev-guides/apps.md), and [`apps/README.md#roadmap`](../../apps/README.md#roadmap) before starting work.
- Follow [Stage 3: Document](../../AGENTS.md#stage-3-document) (`doc-gardening`, `doc-fidelity`, `writing-clearly-and-concisely`, and `mermaid-diagrams`) before finishing and verify with `just docs-check`.
- Never leave a finished item in the frontend roadmap or a stale helper reference in docs.
