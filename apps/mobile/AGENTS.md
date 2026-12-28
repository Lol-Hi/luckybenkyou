# Mobile App Agent Instructions

- **Owned by:** WP8 (Mobile).
- **Reads (do not edit):** `spec/openapi/`, `packages/*`.
- **Invariants:**
  - Share API client types, labels, count bounds, attribution, normalization, and session selectors via `packages/api-client` and `packages/quiz-core`.
  - Implement native furigana segment rendering compatible with `Segment` from `spec/openapi/quiz-api.v1.yaml` (`src/components/FuriganaSentence.tsx`).
  - Include the OpenJLPT / EDRDG attribution line from [`docs/acknowledgements.md`](../../docs/acknowledgements.md) in the mobile app's Settings / About screen (`app/settings.tsx`).
  - `pnpm lint` enforces JSDoc on exported symbols via `eslint-plugin-jsdoc` (`publicOnly: true`, `no-types`).
  - Do **not** add a `build` script to `apps/mobile/package.json` so root `pnpm build` in Linux CI does not attempt native iOS/Android builds.

## Verification Commands

Run from repository root:

```bash
pnpm --filter @luckybenkyou/mobile lint
pnpm --filter @luckybenkyou/mobile typecheck
pnpm --filter @luckybenkyou/mobile test
pnpm --filter @luckybenkyou/mobile run knip
```

## Architecture & Config Notes

- **Expo SDK 58 + Expo Router (`typedRoutes: true`):** Routes live in `app/`; shared components, theme, and state helpers live in `src/`.
- **pnpm Monorepo Metro (`metro.config.js`):** Watches the workspace root and resolves `node_modules` from both `apps/mobile` and the repo root with `unstable_enablePackageExports = true`.
- **Node Vitest (`vitest.config.ts`):** Aliases `react-native` to `src/__tests__/react-native-stub.ts` so pure helper tests (`settings.ts`, `mockApi.ts`, and `src/lib/furigana.ts`) run in Node without simulator binaries.

## Skills Guidance

Load these automatically in [Stage 2](../../AGENTS.md#stage-2-implement):

- **Coding standards:** [`coding-standards`](../../.agents/skills/coding-standards/SKILL.md) with TypeScript idioms in [`references/typescript.md`](../../.agents/skills/coding-standards/references/typescript.md) (Expo Router route files keep `export default`).
- **Code documentation:** [`code-documentation`](../../.agents/skills/code-documentation/SKILL.md) with TSDoc/JSDoc rules in [`references/typescript.md`](../../.agents/skills/code-documentation/references/typescript.md).
- **UX writing & usability:** [`ux-writing-and-heuristics`](../../.agents/skills/ux-writing-and-heuristics/SKILL.md) with [`references/patterns.md`](../../.agents/skills/ux-writing-and-heuristics/references/patterns.md) (the Expo plugin keeps precedence on native platform mechanics).
- **Already-installed primary authority:** **Expo** plugin (`expo-overview`, `expo-router`, `expo-ui`, `expo-native-ui`, `expo-animation`, `eas-*`).
- **Optional React Native supplement:** `callstackincubator/agent-skills` (RN performance/testing) **only** if needed, with this strict tie-breaker:
  - Managed Expo workflows, Expo Router, and config plugins **always** take precedence over bare React Native native-file edits or ejecting.
- **Do not** apply strict code-TDD (`test-driven-development`) to exploratory UI layout work.

## Dead-Code Purge Plan

Before completing any mobile feature or refactor:
1. Establish a green baseline: `pnpm --filter @luckybenkyou/mobile test` and `pnpm --filter @luckybenkyou/mobile typecheck`.
2. Run `pnpm --filter @luckybenkyou/mobile run knip` (`knip.json` configures `app/**/*.{ts,tsx}`, `metro.config.js`, `app.json`, and `src/__tests__/react-native-stub.ts` as entrypoints so Expo Router routes are not falsely flagged as unused).
3. Remove confirmed unused components, exports, and dependencies, then re-run `lint`, `typecheck`, `test`, and `knip`.

## Documentation

- Read [`README.md`](README.md), [`docs/dev-guides/apps.md`](../../docs/dev-guides/apps.md), and [`apps/README.md#roadmap`](../README.md#roadmap) before starting work.
- Follow [Stage 3: Document](../../AGENTS.md#stage-3-document) (`doc-gardening`, `doc-fidelity`, `writing-clearly-and-concisely`, and `mermaid-diagrams`) before finishing and verify with `just docs-check`.
- Never leave a finished item in the frontend roadmap or a stale screen/command reference in docs.

## PR Screenshots

For any PR that changes visible mobile UI, layout, copy, or error states:
1. When an iOS Simulator or Android Emulator is active, capture 1–4 focused PNGs in **Offline Demo Mode** via Expo MCP (`automation_take_screenshot`) into `/tmp/luckybenkyou-pr-shots/` (never commit PNGs to Git).
2. Visually inspect the captured PNGs, reference them in `### Screenshots (UI changes)`, and attach them via `gh pr create --attach` or `gh pr edit --attach`.
3. In headless environments with no running simulator, state `N/A — headless environment (no simulator)` in `### Screenshots (UI changes)`.
