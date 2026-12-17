# Frontend Developer Guide

This guide covers `apps/web/`, shared TypeScript packages (`packages/api-client/`, `packages/quiz-core/`), and `apps/mobile/`. For the system overview, see [`docs/dev-guide.md`](../../docs/dev-guide.md).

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

Both `apps/web/` and `apps/mobile/` depend on `packages/api-client/` for typed HTTP calls and `packages/quiz-core/` for grading and session state. During local frontend development, `api-client/` can target either `backend/` or MSW mock handlers.

## Sub-Components

### Web Screens & Components (`apps/web/`)
- **Purpose:** Renders the three quiz stages (`QuizSetup`, `QuizRunner`, `QuizSummary`) and furigana sentences.
- **Key files:** [`src/App.tsx`](src/App.tsx), [`src/components/QuizSetup.tsx`](src/components/QuizSetup.tsx), [`src/components/QuizRunner.tsx`](src/components/QuizRunner.tsx), [`src/components/FuriganaSentence.tsx`](src/components/FuriganaSentence.tsx), [`src/components/QuizSummary.tsx`](src/components/QuizSummary.tsx)

`App.tsx` loads metadata with TanStack Query (`useQuery`) and starts quizzes via `useMutation`. `FuriganaSentence` maps `Segment[]` into HTML `<ruby>` tags and inline blank buttons or inputs.

### API Client & MSW Mocks
- **Purpose:** Provides typed OpenAPI calls and browser/test mocks matching `spec/openapi/quiz-api.v1.yaml`.
- **Key files:** [`src/lib/api.ts`](src/lib/api.ts), [`src/mocks/handlers.ts`](src/mocks/handlers.ts), [`packages/api-client/src/index.ts`](../../packages/api-client/src/index.ts)

`createQuizApiClient` wraps `openapi-fetch` and throws `QuizApiError` on `ProblemDetails` or HTTP errors. When `VITE_USE_MOCKS=true`, `src/main.tsx` starts the MSW service worker before mounting React.

### Shared Quiz Core (`packages/quiz-core/`)
- **Purpose:** Holds pure TypeScript grading, furigana text helpers, and quiz state transitions.
- **Key files:** [`packages/quiz-core/src/index.ts`](../../packages/quiz-core/src/index.ts)

`normalizeAnswer` applies NFKC normalization and whitespace collapsing, while `checkAnswer` accepts either `answer` or `answer_kana`. `createQuizSession`, `submitAnswer`, `nextQuestion`, and `getQuizSummary` drive quiz state without DOM or React Native dependencies.

### Mobile App (`apps/mobile/`)
- **Purpose:** Expo Router React Native app reusing `api-client` and `quiz-core` across iOS, Android, and web.
- **Key files:** [`apps/mobile/app/_layout.tsx`](../mobile/app/_layout.tsx), [`apps/mobile/src/lib/quizStore.ts`](../mobile/src/lib/quizStore.ts), [`apps/mobile/src/lib/settings.ts`](../mobile/src/lib/settings.ts), [`apps/mobile/src/components/FuriganaSentence.tsx`](../mobile/src/components/FuriganaSentence.tsx)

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

`App.tsx` fetches `/v1/meta` for `Setup` and calls `createQuizSession` on `POST /v1/quizzes` success to enter `InProgress`. Each user submission triggers `submitAnswer` and `checkAnswer`, advancing via `nextQuestion` until the last item moves the session to `Completed`.

## Testing & Verification

See [Setup in README.md](README.md#local) for exact commands, plus [`packages/api-client/README.md`](../../packages/api-client/README.md), [`packages/quiz-core/README.md`](../../packages/quiz-core/README.md), and [`apps/mobile/README.md`](../mobile/README.md). Vitest and React Testing Library cover unit and component specs using `src/mocks/server.ts`. Playwright runs end-to-end flows (`tests/e2e/quiz.spec.ts`) against MSW mocks.

## Implemented Features

| ID | Feature | Key files / entry points | Added in |
|---|---|---|---|
| `FE-01` | Generate TypeScript OpenAPI types and `createQuizApiClient` | [`packages/api-client/src/index.ts`](../../packages/api-client/src/index.ts) | WP6 |
| `FE-02` | Implement pure grading, furigana helpers, and quiz state machine ([diagram](#key-flows)) | [`packages/quiz-core/src/index.ts`](../../packages/quiz-core/src/index.ts) | WP6 |
| `FE-03` | Build React setup, runner, `<ruby>` furigana, and summary views | [`src/App.tsx`](src/App.tsx), [`src/components/QuizRunner.tsx`](src/components/QuizRunner.tsx) | WP6 |
| `FE-04` | Add MSW OpenAPI mocks and Playwright E2E coverage | [`src/mocks/handlers.ts`](src/mocks/handlers.ts), [`tests/e2e/quiz.spec.ts`](tests/e2e/quiz.spec.ts) | WP6 |
| `FE-05` | Build Expo Router mobile app with native furigana and offline demo | [`apps/mobile/app/_layout.tsx`](../mobile/app/_layout.tsx) | WP8 |
| `FE-06` | Isolate mobile workspace knip checks in JS CI | [`apps/mobile/knip.json`](../mobile/knip.json) | #2 |
