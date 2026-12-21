# Quiz Core Package Agent Instructions

- **Owned by:** WP6.
- **Invariants:**
  - Keep pure TypeScript with zero DOM or React Native dependencies so both `apps/web` and `apps/mobile` can import it cleanly.
  - Both `apps/web` and `apps/mobile` depend on `packages/quiz-core` for shared labels, count bounds, attribution, and session selectors. Keep export changes backward-compatible or coordinate updates across both apps.

## Skills Guidance

- **Coding standards:** [`coding-standards`](../../.agents/skills/coding-standards/SKILL.md) with TypeScript idioms in [`references/typescript.md`](../../.agents/skills/coding-standards/references/typescript.md).
- **Code documentation:** [`code-documentation`](../../.agents/skills/code-documentation/SKILL.md) with TSDoc/JSDoc rules in [`references/typescript.md`](../../.agents/skills/code-documentation/references/typescript.md).
- **UX writing & usability:** [`ux-writing-and-heuristics`](../../.agents/skills/ux-writing-and-heuristics/SKILL.md) for shared learner-facing labels, count bounds copy, and validation wording.

## Documentation

- Read [`README.md`](README.md), [`docs/dev-guides/apps.md`](../../docs/dev-guides/apps.md), and [`apps/README.md#roadmap`](../../apps/README.md#roadmap) before starting work.
- Run [`.agents/skills/doc-gardening/SKILL.md`](../../.agents/skills/doc-gardening/SKILL.md) before finishing and verify with `just docs-check`.
- Never leave a finished item in the frontend roadmap or a stale helper reference in docs.
