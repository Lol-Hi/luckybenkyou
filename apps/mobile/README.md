# Mobile App (`apps/mobile/`)

Cross-platform React Native (Expo + Expo Router) app for LuckyBenkyou (`@luckybenkyou/mobile`). Reuses `@luckybenkyou/api-client` and `@luckybenkyou/quiz-core`. See [`docs/dev-guides/apps.md`](../../docs/dev-guides/apps.md) for shared frontend architecture and [`apps/README.md#roadmap`](../README.md#roadmap) for the frontend roadmap.

## Screens (`app/`)

- `_layout.tsx`: Root `QueryClientProvider`, `SettingsProvider`, `QuizProvider`, and Expo Router `Stack` (`Setup`, `Quiz`, `Summary`, `Settings`).
- `index.tsx`: **Quiz Setup** — fetches `GET /v1/meta`, configures quiz options, and starts a session via `POST /v1/quizzes`.
- `quiz.tsx`: **Quiz Runner** — renders native `FuriganaSentence`, shows `BlankHint` on form blanks, grades answers with `submitAnswer`, and shows feedback.
- `summary.tsx`: **Results Summary** — shows score, accuracy percentage, and item-by-item review with readings.
- `settings.tsx`: **Settings & About** — persists API URL, defaults, furigana toggle, and offline demo mode, plus OpenJLPT attribution.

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
