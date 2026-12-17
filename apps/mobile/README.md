# Mobile App (`apps/mobile/`)

Cross-platform React Native (Expo + Expo Router) mobile application for LuckyBenkyou (`@luckybenkyou/mobile`). Reuses `@luckybenkyou/api-client` and `@luckybenkyou/quiz-core`.

## Screens (`app/`)

- `_layout.tsx`: Root `QueryClientProvider`, `SettingsProvider`, `QuizProvider`, and Expo Router `Stack` (`Setup`, `Quiz`, `Summary`, `Settings`).
- `index.tsx`: **Quiz Setup** — fetches `GET /v1/meta` (or offline demo catalog), configures JLPT level, topics, question types (`particle`, `form`), answer mode (`multiple_choice`, `typed`), and question count (`1`–`20`), then starts a quiz via `POST /v1/quizzes`.
- `quiz.tsx`: **Quiz Runner** — renders native `FuriganaSentence` (`Segment[]`), shows `BlankHint` (`dictionary_form`, `dictionary_reading`, `target_label`) on form questions, supports multiple-choice and typed input validated with `checkAnswer`, and shows immediate feedback.
- `summary.tsx`: **Results Summary** — score, accuracy %, and item-by-item review with readings.
- `settings.tsx`: **Settings & About** — persists API Base URL, default mode, default count, show/hide furigana, and offline demo mode via `AsyncStorage`, plus OpenJLPT / EDRDG attribution.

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
- **No Backend Running:** Enable **Offline Demo Mode** in the **Settings** screen to practice with built-in sample N5 items.
