# LuckyBenkyou Developer Guide

This guide explains how LuckyBenkyou's components connect and how requests flow end-to-end. Deep implementation details and feature logs live in each component's `dev-guide.md`.

## System Overview

LuckyBenkyou splits offline linguistic preprocessing (Python) from runtime quiz assembly and conjugation (Go). Shared contracts in [`spec/`](../spec/README.md) bind Python, Go, and TypeScript.

```mermaid
flowchart TD
    OpenJLPT["OpenJLPT (GitHub)"] --> DP["data-pipeline/ (Python)"]
    Spec["spec/ (Contracts & Rules)"] --> DP
    Spec --> BE["backend/ (Go)"]
    Spec --> PCKG["packages/api-client/"]
    DP -->|"staging -> live"| DB[("supabase/ (Postgres)")]
    DB -->|"snapshot"| BE
    BE -->|"REST /v1/*"| WEB["apps/web/ (React)"]
    BE -->|"REST /v1/*"| MOB["apps/mobile/ (Expo)"]
    PCKG --> WEB
    PCKG --> MOB
```
*High-level LuckyBenkyou architecture across offline preprocessing, database, runtime API, and clients.*

## Key Architectural Properties

- **Grammaticality is decided offline.** `data-pipeline/` evaluates slot constraints, builds deduplicated candidate pools, computes nested grammar candidates, and detects sibling `excluded_distractors`. `backend/` never re-derives grammar rules.
- **In-memory content snapshot.** `backend/` loads the `live` `dataset_version` into memory and swaps it atomically on version change. Quiz generation needs zero database round-trips.
- **Rule-table runtime conjugation.** Conjugation rules live as data in [`spec/conjugation/`](../spec/conjugation/rules.yaml). `data-pipeline/` validates expanded bundles against those rules, and `backend/` compiles them via `go generate`.
- **Seeded reproducibility.** Each quiz item is uniquely determined by `(dataset_version, form_id, seed)`. This supports deterministic testing and future server-side grading.

## Quiz Request Lifecycle

```mermaid
sequenceDiagram
    participant Client as apps/web/ or apps/mobile/
    participant API as backend/internal/api
    participant Content as backend/internal/content
    participant Gen as backend/internal/generator
    participant Conj as backend/internal/conjugation
    participant Blank as backend/internal/blanker

    Client->>API: POST /v1/quizzes (level, topics, count, seed)
    API->>Content: Current() -> Snapshot
    API->>Gen: Generate(Snapshot, Request)
    Gen->>Conj: Conjugate(word, reading, class, bundle)
    Conj-->>Gen: Surface, Reading, Segments
    Gen-->>API: []GeneratedItem
    API->>Blank: Blank(item, mode, quizTypes, rng)
    Blank-->>API: BlankedItem (segments + blanks)
    API-->>Client: 200 OK (Quiz JSON)
```
*Runtime flow for `POST /v1/quizzes` from HTTP request through snapshot read, generation, conjugation, and blanking.*

1. `internal/api` validates the request against OpenAPI (`level`, `topics`, `quiz_types`, `mode`, `count`, `seed`).
2. `internal/content` returns the active immutable `Snapshot` (on Lambda, refreshing lazily if `RELOAD_INTERVAL` elapsed).
3. `internal/generator` filters forms, samples with a PCG PRNG seeded from `seed`, and fills slots recursively up to `max_depth`.
4. `internal/conjugation` inflects each word or fixed lexeme to its target bundle and splits kanji/okurigana furigana `Segment` slices.
5. `internal/blanker` picks one quizzable slot (`particle` or `form`), builds choices or typed answers, and attaches hints.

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
