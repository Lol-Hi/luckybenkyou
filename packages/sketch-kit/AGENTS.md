# Sketch Kit Package Agent Instructions

- **Owned by:** WP6 (Web App & Shared JS Packages), consumed by `apps/web` (WP6) and `apps/mobile` (WP8).
- **Invariants:**
  - Keep pure TypeScript with zero DOM (`window`, `document`) or React Native runtime dependencies so both `apps/web` and `apps/mobile` can import it cleanly.
  - Use deterministic positive integer seeds (`SKETCH_SEEDS` or `hashSeed`) for all `roughjs` calls so sketchy strokes never jitter on re-render.
  - Omit `fill` from `roughjs` options when `fillStyle === "none"` or `fill === "transparent"` to avoid invisible hachure strokes.
  - `pnpm lint` enforces JSDoc on exported symbols via `eslint-plugin-jsdoc` (`publicOnly: true`, `no-types`).

## Commands

- Lint, typecheck, test, and build: `pnpm --filter @luckybenkyou/sketch-kit lint`, `pnpm --filter @luckybenkyou/sketch-kit typecheck`, `pnpm --filter @luckybenkyou/sketch-kit test`, `pnpm --filter @luckybenkyou/sketch-kit build`
- Dead-code check: `pnpm --filter @luckybenkyou/web run knip`

## Skills Guidance

Load these automatically in [Stage 2](../../AGENTS.md#stage-2-implement):

- **Coding standards:** [`coding-standards`](../../.agents/skills/coding-standards/SKILL.md) with TypeScript idioms in [`references/typescript.md`](../../.agents/skills/coding-standards/references/typescript.md).
- **Code documentation:** [`code-documentation`](../../.agents/skills/code-documentation/SKILL.md) with TSDoc/JSDoc rules in [`references/typescript.md`](../../.agents/skills/code-documentation/references/typescript.md).

## Dead-Code Purge Plan

Before completing any change in `packages/sketch-kit/`:
1. Establish a green baseline: `pnpm --filter @luckybenkyou/sketch-kit test` and `pnpm --filter @luckybenkyou/sketch-kit typecheck`.
2. Run `pnpm --filter @luckybenkyou/web run knip`.
3. Remove confirmed unused exports, files, or dependencies, then re-run `lint`, `typecheck`, `test`, and `build`.

## Documentation

- Read [`README.md`](README.md), [`docs/dev-guides/apps.md`](../../docs/dev-guides/apps.md), and [`apps/README.md#roadmap`](../../apps/README.md#roadmap) before starting work.
- Follow [Stage 3: Document](../../AGENTS.md#stage-3-document) (`doc-gardening`, `doc-fidelity`, `writing-clearly-and-concisely`, and `mermaid-diagrams`) before finishing and verify with `just docs-check`.
- Never leave a finished item in the frontend roadmap or a stale helper reference in docs.
