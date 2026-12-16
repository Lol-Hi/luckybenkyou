# Web App (`apps/web/`)

Vite + React 19 + TypeScript + TanStack Query web application for LuckyBenkyou quizzes. Consumes `@luckybenkyou/api-client` and `@luckybenkyou/quiz-core`.

## Commands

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
