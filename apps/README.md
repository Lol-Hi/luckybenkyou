# Frontend & Apps (`apps/`)

Frontend clients for LuckyBenkyou: the web app (`apps/web/`) and Expo mobile app (`apps/mobile/`). Both clients consume `@luckybenkyou/api-client`, `@luckybenkyou/quiz-core`, and `@luckybenkyou/sketch-kit`, supporting live `backend/` calls and local mock or demo modes.

## Design Considerations & Required Endpoints

Both clients share the hand-drawn ruled-notebook design system from `packages/sketch-kit/`. State transitions, domain labels, and grading live in `packages/quiz-core/` so web and mobile stay aligned.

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

- [`web/`](web/README.md): Vite + React 19 + TanStack Query web app with `@luckybenkyou/sketch-kit` ruled-notebook UI, `<ruby>` furigana, and MSW mocks.
- [`mobile/`](mobile/README.md): Expo Router React Native app with `@luckybenkyou/sketch-kit` ruled-notebook UI, native furigana, and offline demo mode.
- [`packages/api-client/`](../packages/api-client/README.md) & [`packages/quiz-core/`](../packages/quiz-core/README.md): Shared OpenAPI types, fetch wrapper, grading, and session state.
- [`packages/sketch-kit/`](../packages/sketch-kit/README.md): Shared ruled-notebook tokens, presets, deterministic `roughjs` helpers, brand SVGs, and Excalifont assets.
- [`backend/`](../backend/README.md): Go REST API serving `/v1/*` endpoints.
- [`docs/dev-guides/apps.md`](../docs/dev-guides/apps.md): Shared frontend architecture diagrams, sub-component details, and implemented feature log.

## Main Features

- Configures syllabus, JLPT level, quiz type, and quiz length from `/v1/meta`.
- Renders Japanese sentences with toggleable furigana and inline sketchy blanks on ruled notebook paper.
- Runs multiple-choice quizzes with immediate `正解!`/`ミス` stamp feedback and an interactive summary stamp grid.
- Displays grammar hints and runs offline via MSW mocks on web or built-in N5 items on mobile.

## Roadmap

### Next
- Support upcoming backend user login, progress tracking, and new quiz types (`Vocabulary`, `Kanji`).
- Emit kanji-aligned furigana segments for blanks, choices, and hints (#56).

### Later
- Re-introduce typed answer mode and expand the Expo mobile app (`apps/mobile/`) for store release.
