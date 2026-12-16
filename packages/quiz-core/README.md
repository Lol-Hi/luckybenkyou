# Quiz Core Package (`packages/quiz-core/`)

Platform-agnostic TypeScript helpers shared by `apps/web` and `apps/mobile` with zero DOM or React Native dependencies.

## Commands

```sh
pnpm --filter @luckybenkyou/quiz-core lint
pnpm --filter @luckybenkyou/quiz-core typecheck
pnpm --filter @luckybenkyou/quiz-core test
pnpm --filter @luckybenkyou/quiz-core build
```

## Exports

- **Answer normalization & grading:** `normalizeAnswer(input)`, `checkAnswer(input, blank)` (NFKC normalization + whitespace collapsing, accepts either `answer` or `answer_kana`).
- **Furigana segment helpers:** `segmentsToPlainText(segments, filledBlanks?)`, `segmentsToReading(segments, filledReadings?)`.
- **Quiz session state helpers:** `createQuizSession`, `getCurrentQuizItem`, `submitAnswer`, `nextQuestion`, `getQuizSummary` (with types `QuizSessionState`, `QuizSessionStatus`, `QuizItemResult`, `QuizSummary`).
