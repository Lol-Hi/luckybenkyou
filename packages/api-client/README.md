# API Client Package (`packages/api-client/`)

Generated TypeScript OpenAPI types (`openapi-typescript`) and thin fetch wrapper (`openapi-fetch`) shared by `apps/web` and `apps/mobile`.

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

- `createQuizApiClient(baseUrl?, options?)` — returns `{ getHealth, getMeta, createQuiz }` throwing `QuizApiError` on RFC 9457 `ProblemDetails` or HTTP error responses.
- Domain type aliases from `src/gen/schema.d.ts`: `JLPTLevel`, `QuizType`, `QuizMode`, `HealthResponse`, `MetaResponse`, `CreateQuizRequest`, `Quiz`, `QuizItem`, `Segment`, `Blank`, `Choice`, `BlankHint`, `ProblemDetails`.
