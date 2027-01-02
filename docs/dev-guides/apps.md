# Frontend Developer Guide

This guide explains how the shared TypeScript packages (`packages/api-client/`, `packages/quiz-core/`, `packages/sketch-kit/`) and the web (`apps/web/`) and mobile (`apps/mobile/`) clients work together. For the full system overview, see [System Developer Guide](../dev-guide.md).

## Overview

```mermaid
---
config:
  layout: elk
---
classDiagram
    class OpenAPI["spec/openapi/"]
    namespace pkgs {
        class ApiClient["api-client/"]
        class QuizCore["quiz-core/"]
        class SketchKit["sketch-kit/"]
    }
    namespace clients {
        class Web["web/"]
        class Mobile["mobile/"]
    }
    OpenAPI ..> ApiClient : generates types
    QuizCore ..> ApiClient : types only
    Web --> ApiClient
    Web --> QuizCore
    Web --> SketchKit
    Mobile --> ApiClient
    Mobile --> QuizCore
    Mobile --> SketchKit
```
*Workspace dependencies connecting OpenAPI contracts, shared packages, and frontend apps.*

This guide follows bottom-up dependency layers, starting with shared TypeScript packages and moving to the web and mobile clients, matching the dependency diagram above.

- **API Client (`packages/api-client/`):** Wraps `/v1/*` HTTP calls using types generated from `spec/openapi/quiz-api.v1.yaml`.
- **Shared Quiz Core (`packages/quiz-core/`):** Holds domain labels, answer normalization, grading, and immutable session state helpers with zero UI dependencies.
- **Sketch Kit (`packages/sketch-kit/`):** Exports hand-drawn ruled-notebook tokens, presets, deterministic `roughjs` path generators, static SVGs, and Excalifont assets.
- **Web App (`apps/web/`):** Renders the browser quiz in React with `@luckybenkyou/sketch-kit` ruled-notebook UI, HTML `<ruby>` furigana, and optional network mocks.
- **Mobile App (`apps/mobile/`):** Runs on iOS and Android via Expo Router with `@luckybenkyou/sketch-kit` ruled-notebook UI, persisted device settings, and native furigana layout.

```mermaid
flowchart LR
    subgraph apps["apps/"]
        Web["`web/
        (React UI)`"]
        Mob["`mobile/
        (iOS & Android)`"]
    end
    subgraph pkgs["packages/"]
        Client["`api-client/
        (HTTP client)`"]
    end
    Web --> Client
    Client -->|"live mode"| Backend["`backend/
    (Go API)`"]
    Client -.->|"mock mode"| MSW["`MSW
    (src/mocks/)`"]
    Mob -->|"live mode"| Client
    Mob -.->|"offline demo"| MockApi["`mockApi.ts
    (5 N5 items)`"]
```
*Runtime transport paths showing live Go API calls versus local mock or offline adapters.*

- **Web Live Mode:** `web/src/lib/api.ts` sends requests through `api-client/` to the Go backend; in local dev, `web/vite.config.ts` proxies `/v1` requests to `http://localhost:8080`.
- **Web Mock Mode:** When browser mocking is enabled, `web/src/main.tsx` starts Mock Service Worker (`MSW`), which intercepts `/v1/*` requests from `api-client/` before they leave the browser.
- **Mobile Live vs. Offline Mode:** `resolveQuizClient` in `mobile/app/index.tsx` sends requests through `api-client/` to the configured server URL, or skips HTTP for `mobile/src/lib/mockApi.ts` in offline demo mode.

## Sub-Components

### API Client (`packages/api-client/`)

**Purpose:** Gives web and mobile one shared, type-safe way to call the Quiz API and handle failures predictably.

**Key files:** [`packages/api-client/src/index.ts`](../../packages/api-client/src/index.ts), [`packages/api-client/src/gen/schema.d.ts`](../../packages/api-client/src/gen/schema.d.ts)

`createQuizApiClient(baseUrl, options)` exposes three async methods: 
- `getHealth()` for `GET /v1/health`
- `getMeta()` for `GET /v1/meta`
- `createQuiz(request)` for `POST /v1/quizzes` 

It turns any non-OK HTTP status or server error payload into a single `QuizApiError` so callers never inspect raw responses. By default, it looks up `globalThis.fetch` lazily on each call so local browser mocks and test runners can intercept requests after imports run.

### Shared Quiz Core (`packages/quiz-core/`)

**Purpose:** Keeps Japanese answer grading, input validation, and session transitions identical across web and mobile.

**Key files:** [`packages/quiz-core/src/index.ts`](../../packages/quiz-core/src/index.ts)

`packages/quiz-core/` has zero browser DOM, React, or React Native dependencies and imports only TypeScript types from `@luckybenkyou/api-client`. Isolating pure quiz logic here guarantees both apps grade answers and run sessions the same way, while letting unit tests run fast without a browser or simulator.

```mermaid
---
config:
  layout: elk
---
classDiagram
    class QuizSessionStatus {
        <<enumeration>>
        "answering"
        "reviewed"
        "completed"
    }
    class QuizSessionState {
        +quiz: Quiz
        +currentIndex: number
    }
    class QuizItemResult {
        +formId: string
        +blankId: string
        +userAnswer: string
        +normalizedAnswer: string
        +expectedAnswer: string
        +expectedKana: string
        +isCorrect: boolean
        +item: QuizItem
    }
    class QuizSummary {
        +total: number
        +answered: number
        +correct: number
        +accuracy: number
        +accuracyPercent: number
    }
    class BlankFill {
        +text: string
        +state: "correct" | "incorrect" | "neutral"
    }
    QuizSessionState --> QuizSessionStatus : status
    QuizSessionState "1" *-- "0..*" QuizItemResult : results
    QuizSummary "1" o-- "0..*" QuizItemResult : results
    QuizItemResult ..> BlankFill : builds
```
*Domain models and immutable state structures exported by `packages/quiz-core/src/index.ts`.*

1. **Japanese Answer Checking:** Standardizes full-width and half-width Unicode characters via `NFKC`, trims extra spaces, and accepts either the written answer or its kana reading.
2. **Immutable Session Updates:** `createQuizSession()`, `submitAnswer()`, and `nextQuestion()` return fresh session snapshots as learners start, answer, and advance through a quiz.
3. **Shared UI Labels & Validation:** Provides standard topic, quiz type, and mode labels, `OPENJLPT_ATTRIBUTION`, `validateQuizCount()`, and `formatQuizApiError()` so both clients show consistent copy and error messages.

`quiz-core` does not run a UI loop itself; instead, it exports the transition functions (`createQuizSession`, `submitAnswer`, `nextQuestion`) that advance `QuizSessionState` as each app drives the learner flow below:

```mermaid
stateDiagram-v2
    state "Set up new quiz" as Setup
    state "Answer a<br/>question" as Answering
    state "Review answer<br/>result" as Reviewed
    state "View quiz<br/>summary" as Summary
    state ans_choice <<choice>>
    state rev_choice <<choice>>

    [*] --> Setup
    Setup --> Answering : Start quiz
    Answering --> ans_choice
    ans_choice --> Reviewed : [submit answer]
    ans_choice --> Setup : [reset quiz]
    Reviewed --> rev_choice
    rev_choice --> Summary : [all answered]
    rev_choice --> Answering : [questions left]
    rev_choice --> Setup : [reset quiz]
    Summary --> Setup : Start new quiz
```
*Learner quiz activity loop from setup through answering, reviewing, and viewing the summary.*

- **Session Start (`Set up new quiz`):** When `session` is `null`, starting a quiz calls `createQuizSession(quiz)`, entering the question loop (`"answering"`) while items remain or going straight to `"completed"` if empty.
- **Question Loop (`Answer a question` → `Review answer result`):** Submitting an answer calls `submitAnswer()` (moving `"answering"` to `"reviewed"`), and advancing calls `nextQuestion()` to loop back while questions remain or finish.
- **Summary & Reset (`View quiz summary`):** At `"completed"`, learners review their score and start a new quiz. On web, clicking `"New Quiz!"` runs `handleReset()` (`session = null`); on mobile, `summary.tsx` calls `resetQuiz()` and returns to `/`.

### Sketch Kit (`packages/sketch-kit/`)

**Purpose:** Provides a single platform-agnostic hand-drawn design foundation consumed by both `apps/web/` and `apps/mobile/`.

**Key files:** [`packages/sketch-kit/src/tokens.ts`](../../packages/sketch-kit/src/tokens.ts), [`packages/sketch-kit/src/presets.ts`](../../packages/sketch-kit/src/presets.ts), [`packages/sketch-kit/src/geometry.ts`](../../packages/sketch-kit/src/geometry.ts), [`packages/sketch-kit/src/assets.ts`](../../packages/sketch-kit/src/assets.ts)

`packages/sketch-kit/` has zero DOM or React Native runtime dependencies and outputs deterministic `roughjs` `SketchPath[]` arrays from fixed seeds (`SKETCH_SEEDS` or `hashSeed()`). It also ships shared brand logos, answer stamps, and bundled Excalifont font assets.

### Web App (`apps/web/`)

**Purpose:** Renders the browser quiz experience using React, TanStack Query, and HTML `<ruby>` furigana.

**Key files:** [`web/src/main.tsx`](../../apps/web/src/main.tsx), [`web/src/App.tsx`](../../apps/web/src/App.tsx), [`web/src/lib/api.ts`](../../apps/web/src/lib/api.ts), [`web/src/components/QuizSetup.tsx`](../../apps/web/src/components/QuizSetup.tsx), [`web/src/components/QuizRunner.tsx`](../../apps/web/src/components/QuizRunner.tsx), [`web/src/components/FuriganaSentence.tsx`](../../apps/web/src/components/FuriganaSentence.tsx), [`web/src/components/RubyText.tsx`](../../apps/web/src/components/RubyText.tsx), [`web/src/components/QuizSummary.tsx`](../../apps/web/src/components/QuizSummary.tsx), [`web/src/mocks/handlers.ts`](../../apps/web/src/mocks/handlers.ts)

```mermaid
flowchart TD
    subgraph web["apps/web/src/"]
        Main["main.tsx"] --> App["App.tsx"]
        App -->|"!session"| Setup["QuizSetup.tsx"]
        App -->|"`answering /
        reviewed`"| Runner["QuizRunner.tsx"]
        App -->|"completed"| Summary["QuizSummary.tsx"]
        Runner --> Furigana["`Furigana
        Sentence.tsx`"]
        Summary --> Furigana
    end
```
*Web component tree and conditional stage rendering inside `apps/web/src/`.*

- **Optional Browser Mocks (`MSW`):** `web/src/main.tsx` starts Mock Service Worker before mounting React when `VITE_USE_MOCKS=true`, letting the app run and test offline against sample N5 items.
- **Single-State Screen Switching:** `App.tsx` renders `QuizSetup`, `QuizRunner`, or `QuizSummary` from one `session` state, keeping header controls and a home reset available across screens.
- **Sketch UI Layer:** `web/src/components/sketch/` wraps `@luckybenkyou/sketch-kit` into reusable SVG controls so visual styling stays separate from quiz logic.
- **Display vs. Quiz Flow:** `FuriganaSentence.tsx` and `RubyText.tsx` render toggleable kanji-only `<ruby>` reading guides and inline blanks, while `QuizRunner.tsx` and `QuizSummary.tsx` handle option selection, answer feedback, and question review.

### Mobile App (`apps/mobile/`)

**Purpose:** Delivers the native iOS and Android quiz app using Expo Router, persisted device settings, and Flexbox furigana layout.

**Key files:** [`mobile/app/_layout.tsx`](../../apps/mobile/app/_layout.tsx), [`mobile/app/index.tsx`](../../apps/mobile/app/index.tsx), [`mobile/app/quiz.tsx`](../../apps/mobile/app/quiz.tsx), [`mobile/app/summary.tsx`](../../apps/mobile/app/summary.tsx), [`mobile/app/settings.tsx`](../../apps/mobile/app/settings.tsx), [`mobile/src/lib/quizStore.ts`](../../apps/mobile/src/lib/quizStore.ts), [`mobile/src/lib/settings.ts`](../../apps/mobile/src/lib/settings.ts), [`mobile/src/lib/settingsContext.tsx`](../../apps/mobile/src/lib/settingsContext.tsx), [`mobile/src/lib/mockApi.ts`](../../apps/mobile/src/lib/mockApi.ts), [`mobile/src/lib/furigana.ts`](../../apps/mobile/src/lib/furigana.ts), [`mobile/src/components/FuriganaSentence.tsx`](../../apps/mobile/src/components/FuriganaSentence.tsx), [`mobile/src/components/RubySegment.tsx`](../../apps/mobile/src/components/RubySegment.tsx), [`mobile/src/components/RubyText.tsx`](../../apps/mobile/src/components/RubyText.tsx)

```mermaid
flowchart TD
    subgraph mob["apps/mobile/"]
        Layout["`app/_layout.tsx
        (Stack, stores)`"] --> Setup["`app/index.tsx
        (Setup)`"]
        Layout --> Quiz["`app/quiz.tsx
        (Quiz)`"]
        Layout --> Summary["`app/summary.tsx
        (Summary)`"]
        Layout --> Settings["`app/
        settings.tsx
        (Settings)`"]
        Quiz --> Furigana["`Furigana
        Sentence.tsx`"]
        Summary --> Furigana
    end
```
*Mobile screen stack and shared furigana component tree inside `apps/mobile/`.*

- **Native Screen Stack:** Expo Router manages four screens (`/`, `/quiz`, `/summary`, and modal `/settings`) that share active session state through `QuizProvider` in React context.
- **Sketch UI Layer:** `src/components/sketch/` wraps `@luckybenkyou/sketch-kit` into reusable `react-native-svg` controls so visual styling stays separate from quiz logic.
- **Device-Persisted Settings:** `SettingsProvider` saves learner preferences to `AsyncStorage` in order so rapid updates never overwrite each other.
- **Built-In Offline Demo Mode:** Because phones lack browser service workers, `mockApi.ts` serves local N5 sample items directly when offline demo mode is enabled.
- **Flexbox Furigana Layout:** Because React Native lacks HTML `<ruby>`, `furigana.ts`, `RubyText.tsx`, and `RubySegment.tsx` pair with `FuriganaSentence.tsx` to place readings only above kanji across sentences, blanks, choices, hints, and corrections.

### Web vs. Mobile Differences

| Aspect | Web (`apps/web/`) | Mobile (`apps/mobile/`) |
|---|---|---|
| **Navigation & reset** | Conditional screen render in `App.tsx` with clickable logo and back-button reset | Native Expo Router stack (`/`, `/quiz`, `/summary`, `/settings`) with back navigation |
| **Settings placement** | Inline controls in the top-right header and attribution in the page footer | Separate `/settings` modal opened from the top-right button (preferences, connection, attribution) |
| **Mock / offline data** | Browser `MSW` intercepts HTTP (5 N5 items filtered by topics and quiz types) | Direct `mockApi.ts` adapter skips HTTP (5 N5 items filtered by level, topics, and quiz types) |
| **Persisted settings** | In-memory `Show Furigana` switch (defaults on); setup defaults count to 2 | Five preferences saved on device via `AsyncStorage`; setup defaults count to 5 |

## Testing & Verification

**Strategy & isolation:** 
- Automated frontend tests run with zero live Go backend. 
- Web shares one typed **MSW v2** mock layer ([`apps/web/src/mocks/handlers.ts`](../../apps/web/src/mocks/handlers.ts)) across Vitest/jsdom (`onUnhandledRequest: "error"` fails unexpected network calls) and Playwright Chromium (`VITE_USE_MOCKS=true`). 
- Mobile aliases `react-native` to [`react-native-stub.ts`](../../apps/mobile/src/__tests__/react-native-stub.ts) so logic, settings, and offline catalog tests run in Node without Metro or simulators.

| Layer / Focus | Test File(s) | What It Guards Against |
|---|---|---|
| **API client contract** | [`packages/api-client/`](../../packages/api-client/README.md) | OpenAPI TypeScript drift and type mismatches (verified via codegen drift check, ESLint, and `tsc` rather than runtime unit tests). |
| **Shared quiz core** | [`quiz-core.test.ts`](../../packages/quiz-core/src/__tests__/quiz-core.test.ts) | Japanese normalization bugs (NFKC and full-width spaces), illegal state transitions, count validation priority, and unreadable API error copy. |
| **Web component integration** | [`App.test.tsx`](../../apps/web/src/__tests__/App.test.tsx) | Broken React + TanStack Query + `quiz-core` wiring, missing `<ruby>` furigana or `aria-invalid` semantics, and failed 503 retry recovery. |
| **Web browser E2E** | [`quiz.spec.ts`](../../apps/web/tests/e2e/quiz.spec.ts) | Real Chromium bundling, service-worker interception, and visibility issues that jsdom cannot reproduce. |
| **Mobile unit & offline catalog** | [`furigana.test.ts`](../../apps/mobile/src/__tests__/furigana.test.ts), [`mockApi.test.ts`](../../apps/mobile/src/__tests__/mockApi.test.ts), [`settings.test.ts`](../../apps/mobile/src/__tests__/settings.test.ts) | Broken native ruby wrapping or screen-reader labels, offline catalog drift from `quiz-core`, and crashes from corrupt `AsyncStorage` or URLs. |

**CI-only & static gates:** `ci-js.yml` verifies OpenAPI client drift (`@luckybenkyou/api-client gen` plus `git diff --exit-code`), ESLint, `tsc`, and Knip (`apps/web/knip.json` and `apps/mobile/knip.json`). It also builds production bundles and runs Playwright Chromium E2E, which root `just test` skips.

For exact workspace commands, see [Setup in README.md](../../apps/README.md#local) along with [`web/README.md`](../../apps/web/README.md), [`packages/api-client/README.md`](../../packages/api-client/README.md), [`packages/quiz-core/README.md`](../../packages/quiz-core/README.md), and [`mobile/README.md`](../../apps/mobile/README.md).

## Implemented Features

| ID | Feature | Key files / entry points | Added in |
|---|---|---|---|
| `FE-01` | Generate TypeScript OpenAPI types and `createQuizApiClient` ([API Client](#api-client-packagesapi-client)) | [`packages/api-client/src/index.ts`](../../packages/api-client/src/index.ts) | WP6 |
| `FE-02` | Implement pure grading, furigana helpers, and quiz state machine ([lifecycle diagram](#shared-quiz-core-packagesquiz-core)) | [`packages/quiz-core/src/index.ts`](../../packages/quiz-core/src/index.ts) | WP6 |
| `FE-03` | Build React setup, runner, `<ruby>` furigana, and summary views ([Web App](#web-app-appsweb)) | [`web/src/App.tsx`](../../apps/web/src/App.tsx), [`web/src/components/QuizRunner.tsx`](../../apps/web/src/components/QuizRunner.tsx) | WP6 |
| `FE-04` | Add MSW OpenAPI mocks and Playwright E2E coverage | [`web/src/mocks/handlers.ts`](../../apps/web/src/mocks/handlers.ts), [`web/tests/e2e/quiz.spec.ts`](../../apps/web/tests/e2e/quiz.spec.ts) | WP6 |
| `FE-05` | Build Expo Router mobile app with native furigana and offline demo ([Mobile App](#mobile-app-appsmobile)) | [`mobile/app/_layout.tsx`](../../apps/mobile/app/_layout.tsx) | WP8 |
| `FE-06` | Isolate mobile workspace knip checks in JS CI | [`mobile/knip.json`](../../apps/mobile/knip.json) | #2 |
| `FE-07` | Unify topic/type selection, learner UX copy, and root-cause count/API validation | [`packages/quiz-core/src/index.ts`](../../packages/quiz-core/src/index.ts), [`web/src/components/QuizSetup.tsx`](../../apps/web/src/components/QuizSetup.tsx), [`mobile/app/index.tsx`](../../apps/mobile/app/index.tsx) | #36 |
| `FE-08` | Add `@luckybenkyou/sketch-kit` tokens, presets, deterministic `roughjs` helpers, brand SVGs, and Excalifont | [`packages/sketch-kit/src/index.ts`](../../packages/sketch-kit/src/index.ts), [`web/public/favicon.svg`](../../apps/web/public/favicon.svg), [`mobile/app.json`](../../apps/mobile/app.json) | #47 |
| `FE-09` | Adopt hand-drawn ruled-notebook Web UI with `sketch-kit` primitives, `Show Furigana` switch, and stamp summary | [`web/src/App.tsx`](../../apps/web/src/App.tsx), [`web/src/components/sketch/SketchButton.tsx`](../../apps/web/src/components/sketch/SketchButton.tsx) | #47 |
| `FE-10` | Adopt `@luckybenkyou/sketch-kit` ruled-notebook UI, `Excalifont`, `react-native-svg` primitives, and stamp-grid summary on mobile | [`mobile/app/_layout.tsx`](../../apps/mobile/app/_layout.tsx), [`mobile/src/components/sketch/RuledPaperBackground.tsx`](../../apps/mobile/src/components/sketch/RuledPaperBackground.tsx) | #47 |
| `FE-11` | Render furigana only above kanji across web blanks, choices, hints, and summary corrections with 5-item MSW mocks | [`packages/quiz-core/src/index.ts`](../../packages/quiz-core/src/index.ts), [`web/src/components/RubyText.tsx`](../../apps/web/src/components/RubyText.tsx), [`web/src/mocks/data.ts`](../../apps/web/src/mocks/data.ts) | #56 |
| `FE-12` | Render furigana only above kanji across mobile blanks, choices, hints, and summary corrections with offline demo segments | [`mobile/src/lib/furigana.ts`](../../apps/mobile/src/lib/furigana.ts), [`mobile/src/components/RubyText.tsx`](../../apps/mobile/src/components/RubyText.tsx), [`mobile/src/lib/mockApi.ts`](../../apps/mobile/src/lib/mockApi.ts) | #56 |
