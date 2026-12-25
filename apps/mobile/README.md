# Mobile App (`apps/mobile/`)

Cross-platform React Native (Expo + Expo Router) app for LuckyBenkyou (`@luckybenkyou/mobile`). Reuses `@luckybenkyou/api-client`, `@luckybenkyou/quiz-core`, and `@luckybenkyou/sketch-kit` for a hand-drawn ruled-notebook UI. See [`docs/dev-guides/apps.md`](../../docs/dev-guides/apps.md) for shared frontend architecture and [`apps/README.md#roadmap`](../README.md#roadmap) for the frontend roadmap.

## Screens (`app/`)

- `_layout.tsx`: Root layout loading fonts, React Query, settings and quiz providers, and the Expo Router stack.
- `index.tsx`: **Quiz Setup** — fetches `GET /v1/meta`, configures quiz options, and starts a quiz session.
- `quiz.tsx`: **Quiz Runner** — displays progress, sentences with furigana and blanks, grammar hints, choices, and answer feedback.
- `summary.tsx`: **Results Summary** — shows the final score, interactive question review, and a new-quiz action.
- `settings.tsx`: **Settings & About** — modal for display preferences, offline demo mode, API URL, and data attribution.

## Commands

Run from the repository root (`pnpm --filter @luckybenkyou/mobile <script>`) or inside `apps/mobile/`:

```bash
# Start Expo dev server (iOS Simulator, Android Emulator, or Expo Go)
pnpm --filter @luckybenkyou/mobile dev

# Lint, typecheck, unit tests (Node Vitest), and dead-code check
pnpm --filter @luckybenkyou/mobile lint
pnpm --filter @luckybenkyou/mobile typecheck
pnpm --filter @luckybenkyou/mobile test
pnpm --filter @luckybenkyou/mobile run knip
```

## API Base URL Notes

- **iOS Simulator / Web:** `http://localhost:8080` (default)
- **Android Emulator:** `http://10.0.2.2:8080`
- **Physical Device:** `http://<your-lan-ip>:8080`
- **No Backend Running:** Enable **Offline Demo Mode** in **Settings** to practice with built-in sample N5 items.
