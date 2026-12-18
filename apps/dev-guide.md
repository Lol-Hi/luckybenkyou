# Frontend Developer Guide

This guide covers `apps/web/`, shared TypeScript packages (`packages/api-client/`, `packages/quiz-core/`), and `apps/mobile/`. For the system overview, see [`docs/dev-guide.md`](../docs/dev-guide.md).

## Overview

```mermaid
flowchart LR
    subgraph apps["apps/"]
        Web["web/ (React)"]
        Mob["mobile/ (Expo)"]
    end
    subgraph pkgs["packages/"]
        Client["api-client/"]
        Core["quiz-core/"]
    end
    Web --> Client
    Web --> Core
    Mob --> Client
    Mob --> Core
    Client -->|"REST /v1/*"| API["backend/ or MSW"]
```
*Web and mobile apps share generated OpenAPI types and platform-agnostic quiz logic.*

- **Apps (`apps/web/`, `apps/mobile/`):** Render quiz screens while sharing client and grading packages.
- **Packages (`api-client/`, `quiz-core/`):** Provide typed `/v1/*` HTTP calls, shared domain constants, answer grading, and session selectors.
- **Backend Target:** `api-client/` calls `backend/` in production or MSW mocks during local development.

## Sub-Components

### Web Screens & Components (`apps/web/`)
- **Purpose:** Renders the three quiz stages (`QuizSetup`, `QuizRunner`, `QuizSummary`) and furigana sentences.
- **Key files:** [`web/src/App.tsx`](web/src/App.tsx), [`web/src/components/QuizSetup.tsx`](web/src/components/QuizSetup.tsx), [`web/src/components/QuizRunner.tsx`](web/src/components/QuizRunner.tsx), [`web/src/components/FuriganaSentence.tsx`](web/src/components/FuriganaSentence.tsx), [`web/src/components/QuizSummary.tsx`](web/src/components/QuizSummary.tsx)

`App.tsx` loads metadata with TanStack Query (`useQuery`) and starts quizzes via `useMutation`. `FuriganaSentence` maps `Segment[]` into HTML `<ruby>` tags and inline blank buttons or inputs.

### API Client & MSW Mocks
- **Purpose:** Provides typed OpenAPI calls and browser/test mocks matching `spec/openapi/quiz-api.v1.yaml`.
- **Key files:** [`web/src/lib/api.ts`](web/src/lib/api.ts), [`web/src/mocks/handlers.ts`](web/src/mocks/handlers.ts), [`packages/api-client/src/index.ts`](../packages/api-client/src/index.ts)

`createQuizApiClient` wraps `openapi-fetch` and throws `QuizApiError` on `ProblemDetails` or HTTP errors. When `VITE_USE_MOCKS=true`, `src/main.tsx` starts the MSW service worker before mounting React.

### Shared Quiz Core (`packages/quiz-core/`)
- **Purpose:** Canonical owner of domain labels, quiz count bounds, OpenJLPT attribution, grading, furigana helpers, and session selectors. Both `apps/web/` and `apps/mobile/` depend on it.
- **Key files:** [`packages/quiz-core/src/index.ts`](../packages/quiz-core/src/index.ts)

`normalizeAnswer` applies NFKC normalization, and `checkAnswer` accepts `answer` or `answer_kana`. `createQuizSession`, `submitAnswer`, `nextQuestion`, and `getQuizSummary` manage session state. `validateQuizCount`, `formatQuizApiError`, and session selectors derive UI validation and view models.

### Mobile App (`apps/mobile/`)
- **Purpose:** Expo Router React Native app reusing `api-client` and `quiz-core` across iOS, Android, and web.
- **Key files:** [`apps/mobile/app/_layout.tsx`](mobile/app/_layout.tsx), [`apps/mobile/src/lib/quizStore.ts`](mobile/src/lib/quizStore.ts), [`apps/mobile/src/lib/settings.ts`](mobile/src/lib/settings.ts), [`apps/mobile/src/components/FuriganaSentence.tsx`](mobile/src/components/FuriganaSentence.tsx)

`apps/mobile/` adds `AsyncStorage`-backed settings (API base URL, furigana toggle, offline demo mode) and native furigana rendering.

## Key Flows

```mermaid
stateDiagram-v2
    [*] --> Setup: GET /v1/meta
    Setup --> InProgress: POST /v1/quizzes<br/>createQuizSession()
    InProgress --> Answered: submitAnswer()<br/>checkAnswer()
    Answered --> InProgress: nextQuestion()<br/>(more items)
    Answered --> Completed: nextQuestion()<br/>(last item)
    Completed --> Setup: Start new quiz
```
*Client quiz session lifecycle driven by `packages/quiz-core/` state helpers.*

- **Setup:** `App.tsx` loads `/v1/meta` and calls `createQuizSession` on `POST /v1/quizzes` success.
- **InProgress → Answered:** User submissions trigger `submitAnswer()` and `checkAnswer()`.
- **Completed:** `nextQuestion()` advances items until the last question transitions to the summary view.

## Testing & Verification

See [Setup in README.md](README.md#local) for workspace commands, plus [`web/README.md`](web/README.md), [`packages/api-client/README.md`](../packages/api-client/README.md), [`packages/quiz-core/README.md`](../packages/quiz-core/README.md), and [`mobile/README.md`](mobile/README.md). Vitest and React Testing Library cover unit and component specs using `web/src/mocks/server.ts`. Playwright runs end-to-end flows (`web/tests/e2e/quiz.spec.ts`) against MSW mocks.

## Implemented Features

| ID | Feature | Key files / entry points | Added in |
|---|---|---|---|
| `FE-01` | Generate TypeScript OpenAPI types and `createQuizApiClient` | [`packages/api-client/src/index.ts`](../packages/api-client/src/index.ts) | WP6 |
| `FE-02` | Implement pure grading, furigana helpers, and quiz state machine ([diagram](#key-flows)) | [`packages/quiz-core/src/index.ts`](../packages/quiz-core/src/index.ts) | WP6 |
| `FE-03` | Build React setup, runner, `<ruby>` furigana, and summary views | [`web/src/App.tsx`](web/src/App.tsx), [`web/src/components/QuizRunner.tsx`](web/src/components/QuizRunner.tsx) | WP6 |
| `FE-04` | Add MSW OpenAPI mocks and Playwright E2E coverage | [`web/src/mocks/handlers.ts`](web/src/mocks/handlers.ts), [`web/tests/e2e/quiz.spec.ts`](web/tests/e2e/quiz.spec.ts) | WP6 |
| `FE-05` | Build Expo Router mobile app with native furigana and offline demo | [`apps/mobile/app/_layout.tsx`](mobile/app/_layout.tsx) | WP8 |
| `FE-06` | Isolate mobile workspace knip checks in JS CI | [`apps/mobile/knip.json`](mobile/knip.json) | #2 |
| `FE-07` | Unify topic/type selection, learner UX copy, and root-cause count/API validation | [`packages/quiz-core/src/index.ts`](../packages/quiz-core/src/index.ts), [`web/src/components/QuizSetup.tsx`](web/src/components/QuizSetup.tsx), [`mobile/app/index.tsx`](mobile/app/index.tsx) | #36 |
