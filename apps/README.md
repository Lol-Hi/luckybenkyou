# Frontend & Apps (`apps/`)

Frontend clients for LuckyBenkyou: the web app (`apps/web/`) and Expo mobile app (`apps/mobile/`). Both clients consume `@luckybenkyou/api-client` and `@luckybenkyou/quiz-core`, supporting live `backend/` calls and local mock or demo modes.

## Design Considerations & Required Endpoints

The current UI is an early baseline that will be overhauled as backend features grow. State transitions, domain labels, and grading live in `packages/quiz-core/` so web and mobile stay aligned.

Required backend endpoints from [`spec/openapi/quiz-api.v1.yaml`](../spec/openapi/quiz-api.v1.yaml):
- `GET /v1/meta`: Fetches available JLPT levels, topics, quiz types, quiz modes, and `dataset_version` for setup.
- `POST /v1/quizzes`: Generates a deterministic quiz session from selected setup options.
- `GET /v1/health`: Optional readiness check for diagnostics.

## Setup

### Local
```sh
# Install workspace dependencies (from repo root)
pnpm install

# Lint, typecheck, test, and build across JS workspaces
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

See [`web/README.md`](web/README.md#commands) for Vite dev server, MSW mock mode, and Playwright E2E commands. See [`mobile/README.md`](mobile/README.md#commands) for Expo dev server and mobile test commands.

### Cloud
The web app deploys to Vercel via [`.github/workflows/deploy-web.yml`](../.github/workflows/deploy-web.yml). See [Stage 5 of the Deployment Runbook](../docs/deployment.md#stage-5--provision-vercel-deploy-web--wire-cors). Mobile builds use Expo EAS configured in [`mobile/eas.json`](mobile/eas.json) and are not yet deployed to stores.

## High-Level Architecture

- [`web/`](web/README.md): Vite + React 19 + TanStack Query web app with `<ruby>` furigana and MSW mocks.
- [`mobile/`](mobile/README.md): Expo Router React Native app with `@luckybenkyou/sketch-kit` ruled-notebook UI, native furigana, and offline demo mode.
- [`packages/api-client/`](../packages/api-client/README.md) & [`packages/quiz-core/`](../packages/quiz-core/README.md): Shared OpenAPI types, fetch wrapper, grading, and session state.
- [`backend/`](../backend/README.md): Go REST API serving `/v1/*` endpoints.
- [`docs/dev-guides/apps.md`](../docs/dev-guides/apps.md): Shared frontend architecture diagrams, sub-component details, and implemented feature log.

## Main Features

- Configures quiz level, topics, question types (`particle`, `form`), answer mode, and item count from `/v1/meta`.
- Renders Japanese sentences with furigana (`<ruby>` on web, native layout on mobile) and interactive blanks.
- Supports both multiple-choice options and typed answers with NFKC/kana normalization via `checkAnswer`.
- Displays form hints (`dictionary_form`, `dictionary_reading`, `target_label`) and immediate feedback before the summary screen.
- Runs offline using MSW OpenAPI mocks on web or built-in sample N5 items on mobile.

## Roadmap

### Next
- Overhaul the quiz UI to display richer grammar details, explanations, and feedback.
- Support upcoming backend user login, progress tracking, and new quiz types.

### Later
- Expand the Expo mobile app (`apps/mobile/`) for feature parity and store release.
