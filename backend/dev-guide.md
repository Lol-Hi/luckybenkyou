# Backend Developer Guide

This guide covers the Go packages inside `backend/`. For the cross-component architecture, see [`docs/dev-guide.md`](../docs/dev-guide.md).

## Overview

```mermaid
flowchart LR
    subgraph be["backend/"]
        Entry["`cmd/api or
        cmd/lambda`"] --> API
        subgraph internal["internal/"]
            API["api"] --> Content["content"]
            Content --> Store["store (sqlc)"]
            API --> Gen["generator"]
            Gen --> Conj["conjugation"]
            API --> Blank["blanker"]
        end
    end
    Store --> DB[("`supabase/
    content.*`")]
```
*Package dependencies inside the Go backend from entrypoints and OpenAPI handlers down to Postgres and quiz assembly.*

- **Entrypoints (`cmd/api`, `cmd/lambda`):** Boot the runtime and delegate HTTP routing to `internal/api`.
- **Snapshot (`content`, `store`):** Read `live` `content.*` tables from `supabase/` into memory.
- **Assembly (`generator`, `conjugation`, `blanker`):** Sample forms, inflect words, and blank target slots in memory.

## Sub-Components

### Entrypoints, Config & API Layer
- **Purpose:** Boots the HTTP or Lambda runtime, loads env config, and handles `/v1/*` requests.
- **Key files:** [`cmd/api/main.go`](cmd/api/main.go), [`cmd/lambda/main.go`](cmd/lambda/main.go), [`internal/config/config.go`](internal/config/config.go), [`internal/api/server.go`](internal/api/server.go), [`internal/api/middleware.go`](internal/api/middleware.go)

`cmd/api` polls for dataset updates in the background and listens on `PORT`. `cmd/lambda` uses `withLazyReload` to check `RELOAD_INTERVAL` per request and adapts HTTP via `lambdaurl.Wrap`. `Server` accepts a `SnapshotProvider`, implements `gen.StrictServerInterface`, and returns RFC 9457 `ProblemDetails` on errors.

### Snapshot Loader & Manager
- **Purpose:** Reads the `live` `content.*` dataset into an immutable `Snapshot` and swaps it atomically.
- **Key files:** [`internal/content/manager.go`](internal/content/manager.go), [`internal/content/loader.go`](internal/content/loader.go), [`internal/content/snapshot.go`](internal/content/snapshot.go), [`internal/store/content.sql.go`](internal/store/content.sql.go)

`PostgresLoader` runs read-only transactions (`SET LOCAL ROLE backend_reader`) via `sqlc` queries. `BuildSnapshot` validates slot roles (`Role*`) and `bundle_id` support via `conjugation.Supports`. `Manager` stores the active `*Snapshot` in `atomic.Pointer` and bounds each background poll reload with a timeout.

### Conjugation Engine
- **Purpose:** Inflects words at runtime from generated `spec/conjugation/` tables and splits furigana spans.
- **Key files:** [`internal/conjugation/engine.go`](internal/conjugation/engine.go), [`internal/conjugation/bundle.go`](internal/conjugation/bundle.go), [`internal/conjugation/furigana.go`](internal/conjugation/furigana.go), [`internal/conjugation/cmd/genrules/main.go`](internal/conjugation/cmd/genrules/main.go)

```mermaid
flowchart LR
    Spec["`spec/conjugation/
    *.yaml`"] -->|"go generate"| Rules
    Input["`word, reading,
    conjClass, Bundle`"] --> Resolve
    subgraph conj["internal/conjugation/"]
        Rules["rules_gen.go"] --> Resolve["resolveSteps()"]
        Resolve --> Apply["applyRuleStep()"]
        Apply --> Split["SplitFurigana()"]
    end
    Split --> Out["`Result {Surface,
    Reading, Segments}`"]
```
*Runtime conjugation pipeline from compiled spec rules through step application to furigana segment alignment.*

- **Build-Time Codegen:** `genrules` compiles `spec/conjugation/` YAML files into `rules_gen.go`.
- **Step Resolution:** `resolveSteps()` and `applyRuleStep()` mutate surface and kana strings together.
- **Furigana Split:** `SplitFurigana()` aligns kanji and okurigana spans into `Result.Segments`.

### Quiz Generator
- **Purpose:** Filters forms, samples deterministically with PCG, and fills slots recursively.
- **Key files:** [`internal/generator/generator.go`](internal/generator/generator.go)

`Generate` filters `Snapshot.Forms` by requested `level`, `topics`, and `quiz_types`, then samples with `NewPCG`. `fillFormRecursive` picks vocab from candidate pools, resolves fixed lexemes, or nests compatible forms up to `max_depth`. It invokes `conjugation.Conjugate` for every inflectable slot.

### Blanker
- **Purpose:** Picks one quizzable slot per generated item and builds answers, choices, and hints.
- **Key files:** [`internal/blanker/blanker.go`](internal/blanker/blanker.go)

`Blank` chooses a candidate slot (`particle` or `form`) and converts its position into a blank `Segment`. For `multiple_choice`, it builds four options: particle choices exclude `excluded_distractors`, while form choices vary inflection bundles. For `form` blanks, it attaches `BlankHint` (`dictionary_form`, `dictionary_reading`, `target_label`).

## Key Flows

### Quiz Request Lifecycle

```mermaid
sequenceDiagram
    participant Client as Client
    box transparent backend/internal/
        participant API as api
        participant Mgr as content
        participant Gen as generator
        participant Conj as conjugation
        participant Blank as blanker
    end

    Client->>+API: POST /v1/quizzes
    API->>+Mgr: Current()
    Mgr-->>-API: *Snapshot
    API->>+Gen: Generate(snap, req)
    loop Each quiz item
        Gen->>+Conj: Conjugate(<br/>word, class, bundle)
        Conj-->>-Gen: Surface, Segments
    end
    Gen-->>-API: []GeneratedItem
    API->>+Blank: Blank(<br/>item, mode, types)
    Blank-->>-API: BlankedItem
    API-->>-Client: 200 OK (Quiz JSON)
```
*Internal backend flow for `POST /v1/quizzes` from OpenAPI validation through snapshot read, generation, conjugation, and blanking.*

- **`api`:** Validates OpenAPI inputs (`level`, `topics`, `quiz_types`, `mode`, `count`, `seed`) and serializes the `Quiz` response.
- **`content`:** Returns the active immutable `*Snapshot` without blocking or querying Postgres.
- **`generator`:** Filters matching forms, samples with a PCG PRNG, and recursively fills slots up to `max_depth`.
- **`conjugation`:** Inflects each word or fixed lexeme to its target bundle and splits furigana `Segment` slices.
- **`blanker`:** Picks one quizzable slot, constructs choices or typed answers, and attaches form hints.

## Testing & Verification

See [Testing & Verification in README.md](README.md#testing--verification) for exact commands. `golden_test.go` checks all 318 rows in `spec/conjugation/golden/*.csv`, while `fuzz_test.go` checks panic-freedom. `handler_test.go` validates responses against OpenAPI, and `integration_test.go` exercises `PostgresLoader` against local Supabase.

## Implemented Features

| ID | Feature | Key files / entry points | Added in |
|---|---|---|---|
| `BE-01` | Compile `spec/conjugation/` rules and inflect with furigana ([diagram](#conjugation-engine)) | [`internal/conjugation/engine.go`](internal/conjugation/engine.go), [`internal/conjugation/furigana.go`](internal/conjugation/furigana.go) | WP4 |
| `BE-02` | Load `live` `content.*` snapshot into `atomic.Pointer` with compatibility checks | [`internal/content/manager.go`](internal/content/manager.go), [`internal/content/loader.go`](internal/content/loader.go) | WP5 |
| `BE-03` | Generate seeded quizzes with recursive nested slots | [`internal/generator/generator.go`](internal/generator/generator.go) | WP5 |
| `BE-04` | Blank particle/form slots with distractors and hints | [`internal/blanker/blanker.go`](internal/blanker/blanker.go) | WP5 |
| `BE-05` | Serve `/v1/health`, `/v1/meta`, and `/v1/quizzes` via `oapi-codegen` strict server ([diagram](#quiz-request-lifecycle)) | [`internal/api/server.go`](internal/api/server.go) | WP5 |
| `BE-06` | Run local HTTP server (`cmd/api`) with background polling | [`cmd/api/main.go`](cmd/api/main.go) | WP5 |
| `BE-07` | Run AWS Lambda entrypoint (`cmd/lambda`) with lazy snapshot refresh | [`cmd/lambda/main.go`](cmd/lambda/main.go) | #3 |
