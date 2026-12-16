# Mobile App Agent Instructions

- **Owned by:** WP8 (Mobile).
- **Reads (do not edit):** `spec/openapi/`, `packages/*`.
- **Invariants:**
  - Share API client types and quiz normalization/state logic via `packages/api-client` and `packages/quiz-core`.
  - Implement native furigana segment rendering compatible with `Segment` from `spec/openapi/quiz-api.v1.yaml`.
  - Include the OpenJLPT / EDRDG attribution line from [`docs/acknowledgements.md`](../../docs/acknowledgements.md) in the mobile app's About screen.

## Skills Guidance

- **Already-installed primary authority:** **Expo** plugin (`expo-overview`, `expo-router`, `expo-ui`, `expo-native-ui`, `expo-animation`, `eas-*`).
- **Optional React Native supplement:** `callstackincubator/agent-skills` (RN performance/testing) **only** if needed, with this strict tie-breaker:
  - Managed Expo workflows, Expo Router, and config plugins **always** take precedence over bare React Native native-file edits or ejecting.
- **Do not** apply strict code-TDD (`test-driven-development`) to exploratory UI layout work.

## Dead-Code Purge Plan

Before completing any mobile feature or refactor:
1. Establish a green baseline: `pnpm test` and `pnpm typecheck`.
2. Run workspace `pnpm exec knip` with Expo Router `app/` route files configured as entrypoints so file-based screens are not falsely flagged as unused.
3. Remove confirmed unused components, exports, and dependencies, then re-run `pnpm typecheck` and `pnpm test`.
