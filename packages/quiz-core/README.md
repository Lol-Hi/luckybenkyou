# Quiz Core Package (`packages/quiz-core/`)

Platform-agnostic TypeScript helpers shared by `apps/web/` and `apps/mobile/` with zero DOM or React Native dependencies. See [`apps/web/dev-guide.md`](../../apps/web/dev-guide.md) for how client flows use these helpers.

## Commands

```sh
pnpm --filter @luckybenkyou/quiz-core lint
pnpm --filter @luckybenkyou/quiz-core typecheck
pnpm --filter @luckybenkyou/quiz-core test
pnpm --filter @luckybenkyou/quiz-core build
```

## Exports

- **Answer grading:** `normalizeAnswer(input)` and `checkAnswer(input, blank)` apply NFKC normalization and accept `answer` or `answer_kana`.
- **Furigana helpers:** `segmentsToPlainText(segments, filledBlanks?)` and `segmentsToReading(segments, filledReadings?)`.
- **Session state:** `createQuizSession`, `getCurrentQuizItem`, `submitAnswer`, `nextQuestion`, and `getQuizSummary` (plus `QuizSessionState`, `QuizSessionStatus`, `QuizItemResult`, `QuizSummary`).
