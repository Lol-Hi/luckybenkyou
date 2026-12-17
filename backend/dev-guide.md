# Backend Developer Guide

This guide covers the Go packages inside `backend/`. For the cross-component architecture, see [`docs/dev-guide.md`](../docs/dev-guide.md).

## Overview

```mermaid
flowchart LR
    Entry["cmd/api or cmd/lambda"] --> API["internal/api"]
    API --> Content["internal/content"]
    Content --> Store["internal/store (sqlc)"]
    Store --> DB[("supabase/ content.*")]
    API --> Gen["internal/generator"]
    Gen --> Conj["internal/conjugation"]
    API --> Blank["internal/blanker"]
```
*Package dependencies inside the Go backend from entrypoints and OpenAPI handlers down to Postgres and quiz assembly.*

## Sub-Components

### Entrypoints, Config & API Layer
- **Purpose:** Boots the HTTP or Lambda runtime, loads env config, and handles `/v1/*` requests.
- **Key files:** [`cmd/api/main.go`](cmd/api/main.go), [`cmd/lambda/main.go`](cmd/lambda/main.go), [`internal/config/config.go`](internal/config/config.go), [`internal/api/server.go`](internal/api/server.go), [`internal/api/middleware.go`](internal/api/middleware.go)

`cmd/api` polls for dataset updates in the background and listens on `PORT`. `cmd/lambda` uses `withLazyReload` to check `RELOAD_INTERVAL` per request and adapts HTTP via `lambdaurl.Wrap`. `Server` implements `gen.StrictServerInterface` and returns RFC 9457 `ProblemDetails` on errors.

### Snapshot Loader & Manager
- **Purpose:** Reads the `live` `content.*` dataset into an immutable `Snapshot` and swaps it atomically.
- **Key files:** [`internal/content/manager.go`](internal/content/manager.go), [`internal/content/loader.go`](internal/content/loader.go), [`internal/content/snapshot.go`](internal/content/snapshot.go), [`internal/store/content.sql.go`](internal/store/content.sql.go)

`PostgresLoader` runs read-only transactions (`SET LOCAL ROLE backend_reader`) via `sqlc` queries. `BuildSnapshot` validates that every form's `bundle_id` is supported by `conjugation.Supports` before activation. `Manager` stores the active `*Snapshot` in `atomic.Pointer` so reads never block.

### Conjugation Engine
- **Purpose:** Inflects words at runtime from generated `spec/conjugation/` tables and splits furigana spans.
- **Key files:** [`internal/conjugation/engine.go`](internal/conjugation/engine.go), [`internal/conjugation/bundle.go`](internal/conjugation/bundle.go), [`internal/conjugation/furigana.go`](internal/conjugation/furigana.go), [`internal/conjugation/cmd/genrules/main.go`](internal/conjugation/cmd/genrules/main.go)

```mermaid
flowchart LR
    Spec["spec/conjugation/*.yaml"] -->|"go generate"| Rules["rules_gen.go"]
    Input["word + reading + conjClass + Bundle"] --> Resolve["resolveSteps()"]
    Rules --> Resolve
    Resolve --> Apply["applyRuleStep() loop"]
    Apply --> Split["SplitFurigana()"]
    Split --> Out["Result {Surface, Reading, Segments}"]
```
*Runtime conjugation pipeline from compiled spec rules through step application to furigana segment alignment.*

`genrules` compiles `forms.yaml`, `steps.yaml`, and `rules.yaml` into `rules_gen.go`. `Conjugate` resolves ordered morphological steps, mutates surface and kana strings together, and aligns kanji/okurigana spans.

### Quiz Generator
- **Purpose:** Filters forms, samples deterministically with PCG, and fills slots recursively.
- **Key files:** [`internal/generator/generator.go`](internal/generator/generator.go)

`Generate` filters `Snapshot.Forms` by requested `level`, `topics`, and `quiz_types`, then samples with `NewPCG`. `fillFormRecursive` picks vocab from candidate pools, resolves fixed lexemes, or nests compatible forms up to `max_depth`. It invokes `conjugation.Conjugate` for every inflectable slot.

### Blanker
- **Purpose:** Picks one quizzable slot per generated item and builds answers, choices, and hints.
- **Key files:** [`internal/blanker/blanker.go`](internal/blanker/blanker.go)

`Blank` chooses a candidate slot (`particle` or `form`) and converts its position into a blank `Segment`. For `multiple_choice`, it builds four options: particle choices exclude `excluded_distractors`, while form choices vary inflection bundles. For `form` blanks, it attaches `BlankHint` (`dictionary_form`, `dictionary_reading`, `target_label`).

## Key Flows

```mermaid
sequenceDiagram
    participant API as internal/api
    participant Mgr as internal/content
    participant Gen as internal/generator
    participant Conj as internal/conjugation
    participant Blank as internal/blanker

    API->>Mgr: Current()
    Mgr-->>API: *Snapshot
    API->>Gen: Generate(snap, req)
    loop Each quiz item
        Gen->>Gen: filterForms() & fillFormRecursive()
        Gen->>Conj: Conjugate(word, reading, class, bundle)
        Conj-->>Gen: Surface, Reading, Segments
    end
    Gen-->>API: []GeneratedItem
    API->>Blank: Blank(item, mode, quizTypes, rng)
    Blank-->>API: BlankedItem
```
*Quiz assembly flow inside the backend for `POST /v1/quizzes`.*

## Testing & Verification

See [Testing & Verification in README.md](README.md#testing--verification) for exact commands. `golden_test.go` checks all 318 rows in `spec/conjugation/golden/*.csv`, while `fuzz_test.go` checks panic-freedom. `handler_test.go` validates responses against OpenAPI, and `integration_test.go` exercises `PostgresLoader` against local Supabase.

## Implemented Features

| ID | Feature | Key files / entry points | Added in |
|---|---|---|---|
| `BE-01` | Compile `spec/conjugation/` rules and inflect with furigana ([diagram](#conjugation-engine)) | [`internal/conjugation/engine.go`](internal/conjugation/engine.go), [`internal/conjugation/furigana.go`](internal/conjugation/furigana.go) | WP4 |
| `BE-02` | Load `live` `content.*` snapshot into `atomic.Pointer` with compatibility checks | [`internal/content/manager.go`](internal/content/manager.go), [`internal/content/loader.go`](internal/content/loader.go) | WP5 |
| `BE-03` | Generate seeded quizzes with recursive nested slots | [`internal/generator/generator.go`](internal/generator/generator.go) | WP5 |
| `BE-04` | Blank particle/form slots with distractors and hints | [`internal/blanker/blanker.go`](internal/blanker/blanker.go) | WP5 |
| `BE-05` | Serve `/v1/health`, `/v1/meta`, and `/v1/quizzes` via `oapi-codegen` strict server ([diagram](#key-flows)) | [`internal/api/server.go`](internal/api/server.go) | WP5 |
| `BE-06` | Run local HTTP server (`cmd/api`) with background polling | [`cmd/api/main.go`](cmd/api/main.go) | WP5 |
| `BE-07` | Run AWS Lambda entrypoint (`cmd/lambda`) with lazy snapshot refresh | [`cmd/lambda/main.go`](cmd/lambda/main.go) | #3 |
