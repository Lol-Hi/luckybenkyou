# Web App (`apps/web/`)

Vite + React 19 + TypeScript + TanStack Query web application for LuckyBenkyou (`@luckybenkyou/web`). Reuses `@luckybenkyou/api-client`, `@luckybenkyou/quiz-core`, and `@luckybenkyou/sketch-kit`. See [`docs/dev-guides/apps.md`](../../docs/dev-guides/apps.md) for shared frontend architecture and [`apps/README.md#roadmap`](../README.md#roadmap) for the frontend roadmap.

## Key Files (`src/`)

- [`src/App.tsx`](src/App.tsx): Ruled-notebook shell with header controls (`Show Furigana`, disabled `Language`/`Log In`) and setup/runner/summary switching.
- [`src/components/`](src/components/QuizRunner.tsx): `QuizSetup`, `QuizRunner`, `FuriganaSentence`, and `QuizSummary` UI components.
- [`src/components/sketch/`](src/components/sketch/SketchButton.tsx): Thin `<svg>` roughjs primitives (`SketchButton`, `SketchDropdown`, `SketchSlider`, `SketchCheckbox`, `SketchSwitch`, `SketchProgressBar`, `SketchStamp`, `SketchVector`).
- [`src/lib/api.ts`](src/lib/api.ts): `quizApi` client instance backed by `@luckybenkyou/api-client`.
- [`src/mocks/`](src/mocks/handlers.ts): MSW OpenAPI mock handlers for offline development and tests.

## Commands

Run from the repository root:

```sh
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

## Cloud

Deployed to Vercel via [`.github/workflows/deploy-web.yml`](../../.github/workflows/deploy-web.yml) and [`vercel.json`](vercel.json). See [Stage 5 of the Deployment Runbook](../../docs/deployment.md#stage-5--provision-vercel-deploy-web--wire-cors).
