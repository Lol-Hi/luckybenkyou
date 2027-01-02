# Quiz Core Package (`packages/quiz-core/`)

Platform-agnostic TypeScript helpers shared by `apps/web/` and `apps/mobile/` with zero DOM or React Native dependencies. Both apps depend on `packages/quiz-core` as the single source of truth for domain constants and quiz logic. See [`docs/dev-guides/apps.md`](../../docs/dev-guides/apps.md) for how client flows use these helpers.

## Commands

```sh
pnpm --filter @luckybenkyou/quiz-core lint
pnpm --filter @luckybenkyou/quiz-core typecheck
pnpm --filter @luckybenkyou/quiz-core test
pnpm --filter @luckybenkyou/quiz-core build
```

## Exports

- **Domain constants & labels:** `MIN_QUIZ_COUNT`, `MAX_QUIZ_COUNT`, `TOPIC_LABELS`, `QUIZ_TYPE_LABELS`, `QUIZ_MODE_LABELS`, `OPENJLPT_ATTRIBUTION`, and `formatTopicLabel(topic)`.
- **Answer grading:** `normalizeAnswer(input)` and `checkAnswer(input, blank)` apply NFKC normalization and accept `answer` or `answer_kana`.
- **Furigana helpers:** `segmentsToPlainText`, `segmentsToReading`, and `resolveRubySegments` with blank, choice, and hint segment selectors.
- **Session state:** `createQuizSession`, `getCurrentQuizItem`, `submitAnswer`, `nextQuestion`, and `getQuizSummary` (plus `QuizSessionState`, `QuizSessionStatus`, `QuizItemResult`, `QuizSummary`).
- **Session view-model selectors:** `getLastReviewedResult`, `getActiveChoices`, `buildReviewedBlankFill`, and `getResultBlankHint` (plus `BlankFill`).
