# API Client Package (`packages/api-client/`)

Generated TypeScript OpenAPI types (`openapi-typescript`) and fetch wrapper (`openapi-fetch`) shared by `apps/web/` and `apps/mobile/`. Generated from [`spec/openapi/quiz-api.v1.yaml`](../../spec/openapi/quiz-api.v1.yaml); see [`docs/dev-guides/apps.md`](../../docs/dev-guides/apps.md) for integration details.

## Commands

```sh
# Regenerate schema types from spec/openapi/quiz-api.v1.yaml
pnpm --filter @luckybenkyou/api-client gen

# Lint, typecheck, and build declaration output
pnpm --filter @luckybenkyou/api-client lint
pnpm --filter @luckybenkyou/api-client typecheck
pnpm --filter @luckybenkyou/api-client build
```

## Exports

- `createQuizApiClient(baseUrl?, options?)`: Returns `{ getHealth, getMeta, createQuiz }` and throws `QuizApiError` on `ProblemDetails` or HTTP errors.
- Type aliases from `src/gen/schema.d.ts`: `JLPTLevel`, `QuizType`, `QuizMode`, `HealthResponse`, `MetaResponse`, `CreateQuizRequest`, `Quiz`, `QuizItem`, `Segment`, `RubySegment`, `Blank`, `Choice`, `BlankHint`, `ProblemDetails`.
