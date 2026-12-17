# LuckyBenkyou Developer Guide

This guide explains how LuckyBenkyou's components connect and how requests flow across boundaries. Deep implementation details and feature logs live in each component's `dev-guide.md`.

## System Overview

LuckyBenkyou splits offline linguistic preprocessing (Python) from runtime quiz assembly and conjugation (Go). Shared contracts in [`spec/`](../spec/README.md) bind Python, Go, and TypeScript.

```mermaid
flowchart TD
    OpenJLPT["`OpenJLPT
    (GitHub)`"] --> DP["`data-pipeline/
    (Python)`"]
    Spec["`spec/
    (Contracts & Rules)`"] --> DP
    Spec --> BE["`backend/
    (Go)`"]
    Spec --> Pkgs
    DP -->|"staging -> live"| DB[("`supabase/
    (Postgres)`")]
    DB -->|"snapshot"| BE
    subgraph Pkgs["packages/"]
        APIClient["api-client/"]
        QuizCore["quiz-core/"]
    end
    subgraph Clients["apps/"]
        Web["web/ (React)"]
        Mob["mobile/ (Expo)"]
    end
    BE -->|"REST /v1/*"| Clients
    Pkgs --> Clients
```
*High-level LuckyBenkyou architecture across offline preprocessing, database, runtime API, shared packages, and clients.*

`data-pipeline/` prepares grammatical datasets offline and publishes them to `supabase/`. `backend/` loads the active snapshot into memory and serves `/v1/*` endpoints to `apps/` clients.

- **Contracts (`spec/`):** Defines feature bundles, JSON schemas, conjugation rules, and the OpenAPI v1 spec.
- **Pipeline (`data-pipeline/`):** Cleans vocabulary, expands grammar templates, and promotes `content.*` datasets.
- **Database (`supabase/`):** Hosts versioned `content.*` tables, least-privilege roles, and atomic promotion functions.
- **Backend (`backend/`):** Serves REST endpoints, samples seeded quizzes, conjugates words, and blanks slots.
- **Shared Packages (`packages/`):** Provides generated OpenAPI types (`api-client/`) and pure quiz helpers (`quiz-core/`).
- **Clients (`apps/`):** Renders quizzes in React (`web/`) and Expo (`mobile/`).

## Key Architectural Properties

- **Grammaticality is decided offline.** `data-pipeline/` evaluates slot constraints, builds deduplicated candidate pools, computes nested grammar candidates, and detects sibling `excluded_distractors`. `backend/` never re-derives grammar rules.
- **In-memory content snapshot.** `backend/` loads the `live` `dataset_version` into memory and swaps it atomically on version change. Quiz generation needs zero database round-trips.
- **Rule-table runtime conjugation.** Conjugation rules live as data in [`spec/conjugation/`](../spec/conjugation/rules.yaml). `data-pipeline/` validates expanded bundles against those rules, and `backend/` compiles them via `go generate`.
- **Seeded reproducibility.** Each quiz item is uniquely determined by `(dataset_version, form_id, seed)`. This supports deterministic testing and future server-side grading.

## Cross-Component Quiz Flow

```mermaid
sequenceDiagram
    participant Client as apps/web/<br/>or apps/mobile/
    participant API as backend/
    participant DB as supabase/<br/>(content.*)

    API->>+DB: Load live<br/>dataset_version
    DB-->>-API: Content snapshot
    Client->>+API: POST /v1/quizzes<br/>(level, topics, seed)
    Note right of API: Zero DB round-trips<br/>during quiz assembly
    API-->>-Client: 200 OK (Quiz JSON)
```
*Cross-component boundary showing offline snapshot loading from Postgres and in-memory quiz serving.*

`backend/` syncs the `live` `content.*` snapshot from `supabase/` at startup or when `RELOAD_INTERVAL` expires. At request time, `backend/` serves `POST /v1/quizzes` from memory with zero database queries. For internal handler, generator, conjugator, and blanker steps, see [Quiz Request Lifecycle in `backend/dev-guide.md`](../backend/dev-guide.md#quiz-request-lifecycle).

## Components

### Data Pipeline & Database
`data-pipeline/` fetches OpenJLPT vocabulary, expands raw templates into canonical feature bundles, computes pools and nested candidates, and validates against `spec/`. It loads versioned rows into Postgres `content.*` staging and promotes them atomically.
See [`data-pipeline/dev-guide.md`](../data-pipeline/dev-guide.md) and [`docs/data-model.md`](data-model.md).

### Backend & Conjugation Engine
`backend/` serves `/v1/health`, `/v1/meta`, and `/v1/quizzes` via `cmd/api` locally or `cmd/lambda` in production. Its conjugation engine compiles `spec/conjugation/` rules at codegen time and validates snapshots on load.
See [`backend/dev-guide.md`](../backend/dev-guide.md).

### Frontend & Shared Packages
`apps/web/` (React + Vite) and `apps/mobile/` (Expo) share generated OpenAPI types in `packages/api-client/` and pure session/grading helpers in `packages/quiz-core/`. Both apps support mock/offline modes when the Go API is not running.
See [`apps/web/dev-guide.md`](../apps/web/dev-guide.md).

### Shared Contracts
[`spec/`](../spec/README.md) is the read-only contract boundary across Python, Go, and TypeScript. Changes follow [ADR 0012](adr/0012-contract-change-process.md) and are validated with `just spec-check`.
