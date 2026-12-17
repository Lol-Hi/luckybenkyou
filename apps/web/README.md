# Web App (`apps/web/`)

Vite + React 19 + TypeScript + TanStack Query web client for LuckyBenkyou quizzes. It stays thin over `@luckybenkyou/api-client` and `@luckybenkyou/quiz-core`, supporting both live `backend/` calls and MSW OpenAPI mocks.

## Design Considerations & Required Endpoints

The current UI is an early baseline that will be overhauled as backend features grow. State transitions and grading live in `packages/quiz-core/` so web and mobile stay aligned.

Required backend endpoints from [`spec/openapi/quiz-api.v1.yaml`](../../spec/openapi/quiz-api.v1.yaml):
- `GET /v1/meta`: Fetches available JLPT levels, topics, quiz types, quiz modes, and `dataset_version` for setup.
- `POST /v1/quizzes`: Generates a deterministic quiz session from selected setup options.
- `GET /v1/health`: Optional readiness check for diagnostics.

## Setup

### Local
```sh
# Install workspace dependencies (from repo root)
pnpm install

# Start Vite dev server against local Go API (proxies /v1 -> http://localhost:8080)
pnpm --filter @luckybenkyou/web dev

# Start Vite dev server with MSW OpenAPI mocks enabled
VITE_USE_MOCKS=true pnpm --filter @luckybenkyou/web dev

# Lint, typecheck, test, build, and dead-code check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm --filter @luckybenkyou/web run knip

# Install Chromium and run Playwright E2E tests (uses VITE_USE_MOCKS=true)
pnpm --filter @luckybenkyou/web exec playwright install chromium
pnpm --filter @luckybenkyou/web test:e2e
```

### Cloud
Deployed to Vercel via [`.github/workflows/deploy-web.yml`](../../.github/workflows/deploy-web.yml) and [`vercel.json`](vercel.json). See [Stage 5 of the Deployment Runbook](../../docs/deployment.md#stage-5--provision-vercel-deploy-web--wire-cors).

## High-Level Architecture

- [`src/App.tsx`](src/App.tsx): Manages TanStack Query calls and switches between setup, runner, and summary views.
- [`src/components/`](src/components/QuizRunner.tsx): `QuizSetup`, `QuizRunner`, `FuriganaSentence`, and `QuizSummary` UI components.
- [`src/lib/api.ts`](src/lib/api.ts) & [`src/mocks/`](src/mocks/handlers.ts): `quizApi` client instance and MSW mock handlers.
- [`packages/api-client/`](../../packages/api-client/README.md) & [`packages/quiz-core/`](../../packages/quiz-core/README.md): Shared OpenAPI types, fetch wrapper, grading, and session state.
- [`apps/mobile/`](../mobile/README.md) & [`dev-guide.md`](dev-guide.md): Sibling Expo mobile app and frontend developer guide.

## Main Features

- Configures quiz level, topics, question types (`particle`, `form`), answer mode, and item count from `/v1/meta`.
- Renders Japanese sentences with `<ruby>` furigana and interactive blanks via `FuriganaSentence`.
- Supports both multiple-choice options and typed answers with NFKC/kana normalization via `checkAnswer`.
- Displays form hints (`dictionary_form`, `dictionary_reading`, `target_label`) and immediate feedback before the summary screen.
- Runs offline against MSW OpenAPI mocks (`VITE_USE_MOCKS=true`) without a running backend.

## Roadmap

### Next
- Overhaul the quiz UI to display richer grammar details, explanations, and feedback.
- Support upcoming backend user login, progress tracking, and new quiz types.
- Docs CI checks → [root roadmap](../../README.md#docs-ci-checks)

### Later
- Expand the Expo mobile app (`apps/mobile/`) for feature parity and store release.
- Production deployment follow-ups → [root roadmap](../../README.md#production-deployment-follow-ups)
