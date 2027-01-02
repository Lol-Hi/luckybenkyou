# Backend Developer Guide

The Go backend loads the active Japanese grammar dataset from Postgres into memory and serves deterministic quiz endpoints over HTTP. For the cross-component architecture, see the [System Developer Guide](../dev-guide.md).

## Overview

```mermaid
flowchart RL
    DB[("`supabase/
    content.*`")] --> Sync["`1. Startup &<br>Snapshot Reload`"]
    Sync -->|"updates cache"| Mem["`In-Memory Cache<br>content.Manager`"]
    Mem -->|"reads (no DB)"| Serve["`2. Quiz Serving<br>(api.Server)`"]
    Serve --> Client["Web / Mobile"]
```
*How `content.Manager` buffers Postgres snapshots in memory between reload triggers and HTTP quiz serving.*

This guide follows that three-part structure matching the diagram above:
1. **The In-Memory Cache (`content.Manager`):** Holds the active validated snapshot pointer and isolates reload writes from lock-free HTTP reads.
2. **Startup & Snapshot Reload Lifecycle:** Coordinated by `content.Manager` to keep the cache fresh from Postgres via local polling (`cmd/api`) or lazy request checks (`cmd/lambda`).
3. **Quiz Request Lifecycle:** Coordinated by `api.Server` to serve `/v1/health`, `/v1/meta`, and `POST /v1/quizzes` directly from the cached snapshot.

## Sub-Components

### The In-Memory Cache (`content.Manager`)
**Purpose:** Buffers the active `live` dataset in memory so HTTP quiz requests read validated data with zero locks and zero database queries.

**Key files:** [`internal/content/manager.go`](../../backend/internal/content/manager.go), [`internal/api/server.go`](../../backend/internal/api/server.go) (`SnapshotProvider` interface)

```mermaid
sequenceDiagram
    box transparent backend/internal/
        participant API as api.Server
        participant Mgr as content.Manager
        participant Loader as PostgresLoader
    end

    Mgr->>+Loader: Check & load live
    Loader-->>-Mgr: Validated *Snapshot
    Mgr->>Mgr: Swap active pointer
    API->>+Mgr: Current() (no DB)
    Mgr-->>-API: Active *Snapshot
```
*How `content.Manager` decouples Postgres reloads from lock-free HTTP snapshot reads.*

- **Updating the cache (from Startup & Reload):** Serializes `PostgresLoader` reloads behind a mutex and swaps the active `*Snapshot` via `atomic.Pointer` only after validation passes, keeping the previous snapshot live if a reload fails.
- **Reading the cache (from Quiz Request Serving):** Exposes only `Current() *Snapshot` (`SnapshotProvider`) to `api.Server` so handlers read immutable snapshots with zero locks, zero Postgres dependency, and a clean `503` before the first load completes.

```mermaid
---
config:
  layout: elk
---
classDiagram
    class Snapshot {
        +DatasetVersion: string
    }
    class Form {
        +ID: string
        +JLPTLevel: string
    }
    class Slot {
        +Position: int
        +Role: string
        +Bundle: Bundle
        +QuizTypes: []string
        +CollocatesWithSlot: string
    }
    class CollocationPoolRef {
        +VocabPoolID: string
        +GrammarPoolID: string
    }
    class VocabPool {
        +ID: string
        +VocabIDs: []string
    }
    class GrammarPool {
        +ID: string
        +BundleID: string
        +MaxJLPTLevel: string
        +FormIDs: []string
    }
    class Vocab {
        +ID: string
        +Word: string
        +Reading: string
        +ConjClass: string
    }
    class Template {
        +ID: string
        +JLPTLevel: string
    }
    class Particle {
        +Surface: string
        +Reading: string
    }
    Snapshot "1" --> "*" Form : Forms
    Snapshot "1" --> "*" Vocab : VocabByID
    Snapshot "1" --> "*" VocabPool : VocabPools
    Snapshot "1" --> "*" GrammarPool : GrammarPools
    Snapshot "1" --> "*" Template : TemplatesByID
    Snapshot "1" --> "*" Particle : Particles
    Form "1" --> "*" Slot : Slots
    Slot "1" --> "*" CollocationPoolRef : Collocations
```
*In-memory `Snapshot` domain graph stored inside `content.Manager`.*

- **Pre-indexed lookups (`Snapshot`, `VocabPool`, `GrammarPool`):** Group forms by JLPT level, word pools by ID, and nested grammar pools by `(role, constraints, bundle_id, max_jlpt_level)` so quiz generation needs no runtime scans or database queries.
- **Validated sentence templates (`Form`, `Slot`, `CollocationPoolRef`):** Store pre-parsed conjugation bundles, quiz eligibility, and per-driver-verb collocation pool pointers so invalid rules never reach `generator`.
- **Omitted fields:** The diagram omits lookup maps (`FormsByLevel`, `FormsByID`), `InlineLexeme`, and leaf metadata fields for readability.

### Startup & Snapshot Reload Lifecycle

`content.Manager` coordinates keeping the in-memory cache fresh, driven by either local background polling or serverless request checks:

```mermaid
sequenceDiagram
    participant Entry as cmd/api or lambda
    box transparent backend/internal/
        participant Mgr as content.Manager
    end
    participant DB as supabase/content.*

    Entry->>+Mgr: Initial load at boot
    Mgr->>+DB: Check & load live
    DB-->>-Mgr: Active *Snapshot
    deactivate Mgr

    alt cmd/api (local)
        Entry->>+Mgr: Poll on interval
        Mgr->>+DB: Reload if changed
        DB-->>-Mgr: Updated *Snapshot
        deactivate Mgr
    else cmd/lambda (prod)
        Entry->>+Mgr: Lazy check on req
        Mgr->>+DB: Reload if stale
        DB-->>-Mgr: Updated *Snapshot
        deactivate Mgr
    end
```
*Boot snapshot load followed by `cmd/api` background polling or `cmd/lambda` lazy per-request refresh.*

- **Startup resilience:** Both entrypoints attempt an initial load at boot and keep booting if Postgres is down, allowing `/v1/*` routes to return `503` instead of crash-looping.

#### Local vs. Serverless Entrypoints
**Purpose:** Boots the local HTTP server or AWS Lambda adapter, loads environment configuration, and connects database polling or lazy refresh to `content.Manager`.

**Key files:** [`cmd/api/main.go`](../../backend/cmd/api/main.go), [`cmd/lambda/main.go`](../../backend/cmd/lambda/main.go), [`internal/config/config.go`](../../backend/internal/config/config.go)

The backend provides two entrypoints because local development and serverless production have different lifecycles:
- **Local development (`cmd/api`):** Runs a persistent HTTP server that polls Postgres in the background via `StartPolling`.
- **Serverless production (`cmd/lambda`):** Freezes between invocations and cannot run background timers, so it caps DB connections, checks for updates lazily on incoming requests via `withLazyReload`, and adapts AWS Lambda traffic with `httpadapter.NewV2`.

| Aspect | `cmd/api` (local dev) | `cmd/lambda` (serverless prod) |
|---|---|---|
| Runtime | Standard `net/http` server on `PORT` | AWS Lambda Function URL via `httpadapter.NewV2` |
| Pool size (`DB_MAX_CONNS`) | `pgxpool` default when `0` | `2` when `0` |
| Snapshot refresh | Background goroutine (`StartPolling`) | Per-request `withLazyReload` (`ReloadIfStale`) |
| Shutdown | 10s graceful HTTP shutdown | Managed by Lambda runtime |

Environment variables are validated at boot so misconfigured processes fail immediately; see the [Backend Environment Variables table](../../backend/README.md#environment-variables).

#### Loading & Validating from Postgres
**Purpose:** Reads the `live` dataset from Postgres in read-only transactions and verifies conjugation rule compatibility before `content.Manager` publishes the snapshot.

**Key files:** [`internal/content/loader.go`](../../backend/internal/content/loader.go), [`internal/content/types.go`](../../backend/internal/content/types.go), [`internal/content/snapshot.go`](../../backend/internal/content/snapshot.go), [`internal/content/validate.go`](../../backend/internal/content/validate.go), [`internal/content/collocations.go`](../../backend/internal/content/collocations.go), [`internal/store/db.go`](../../backend/internal/store/db.go), [`internal/store/models.go`](../../backend/internal/store/models.go), [`internal/store/content.sql.go`](../../backend/internal/store/content.sql.go)

1. **Skip unchanged datasets:** Checking the `live` version ID first avoids reloading all nine versioned content tables (plus `dataset_versions`) when nothing changed.
2. **Read one consistent snapshot:** Reading all nine content tables inside one `RepeatableRead` and `ReadOnly` transaction (assuming `DB_ROLE` when set) prevents mixing rows across a live dataset promotion.
3. **Verify rule support before publishing:** Indexing records and checking every slot against `internal/conjugation` rejects incompatible datasets before they can break quiz generation.
4. **Enforce five collocation invariants before swap:** `BuildSnapshot` checks every collocated slot fail-closed so broken database data never replaces a healthy live snapshot:
   - **A real driver verb must exist:** Every collocated noun must point to a separate, non-nested verb slot with words in its pool. That guarantees the generator always has a concrete verb to look up matching nouns against.
   - **Collocated nouns stay restricted:** Every collocated slot must be a noun with no direct word or grammar pool of its own. This stops the generator from falling back to an unfiltered pool and producing odd sentences like `駅を食べる`.
   - **Every driver verb has an entry:** Every verb in the driver pool must have a matching collocation entry. Whichever verb the generator picks, a matching noun pool always exists.
   - **Narrowed pools are usable:** Every narrowed word or grammar pool must be non-empty, match the slot's role and JLPT level, and support its target conjugation. Every chosen verb therefore leads to valid, conjugatable nouns or clauses.
   - **No leftover rows:** Any collocation row pointing to a missing or non-collocated slot is rejected. This stops stale or miswired rows from sitting silently in a live snapshot.

### Quiz Request Lifecycle

`api.Server` coordinates every incoming HTTP request across the backend, pulling the active snapshot from `content.Manager` and driving validation, generation, and blanking in memory:

```mermaid
sequenceDiagram
    participant Client as Client
    box transparent backend/internal/
        participant API as api.Server
        participant Mgr as content.Manager
        participant Gen as generator
        participant Blank as blanker
    end

    Client->>+API: POST /v1/quizzes
    API->>+Mgr: Current()
    Mgr-->>-API: *Snapshot
    API->>API: Validate inputs
    API->>+Gen: Generate items
    Gen-->>-API: []GeneratedItem
    API->>+Blank: Blank each item
    Blank-->>-API: []BlankedItem
    API-->>-Client: 200 OK (Quiz JSON)
```
*High-level `POST /v1/quizzes` request flow coordinated by `api.Server`.*

- **`api.Server` (central coordinator):** Reads the active `*Snapshot` first (returning `503` if `nil`), validates inputs (`400` on invalid params), and maps missing matching forms to `404`.
- **`generator` & `blanker`:** Driven by `api.Server` to sample forms, inflect words, and build quiz blanks in memory; both call `internal/conjugation` internally (detailed below).

#### HTTP Middleware & API Handlers
**Purpose:** Wraps `api.Server` routes with logging, crash protection, and browser access control, and exposes health, metadata, and quiz endpoints.

**Key files:** [`internal/api/server.go`](../../backend/internal/api/server.go), [`internal/api/middleware.go`](../../backend/internal/api/middleware.go), [`internal/api/gen/server.gen.go`](../../backend/internal/api/gen/server.gen.go)

`NewRouter` wraps `api.Server` in a fixed middleware stack (with `withLazyReload` running outside it on `cmd/lambda`):

`[withLazyReload on Lambda] -> RequestLogger -> Recover -> CORS -> api.Server`

- **`RequestLogger`:** Logs status, bytes, and latency so slow or failing requests are easy to trace.
- **`Recover`:** Catches unexpected panics and returns a `500` `ProblemDetails` JSON error instead of crashing the server.
- **`CORS`:** Restricts browser calls to approved origins and handles `OPTIONS` preflight checks with `204 No Content`.

`api.Server` reads `s.snapshots.Current()` before checking request parameters so callers receive a clear `503` during cold start instead of a misleading `400`.

| Endpoint | Success | Error Responses (`ProblemDetails`) |
|---|---|---|
| `GET /v1/health` | `200` (`status`, `dataset_version`) | `503` (snapshot not loaded) |
| `GET /v1/meta` | `200` (`dataset_version`, `levels`, `topics`, `quiz_types`, `quiz_modes`) | `503` (snapshot not loaded) |
| `POST /v1/quizzes` | `200` (`id`, `dataset_version`, `mode`, `items`) | `400` (invalid input), `404` (no forms), `500` (internal), `503` (no snapshot) |

#### Quiz Generator
**Purpose:** Filters matching grammar forms from the active snapshot, seeds a deterministic random generator, and fills sentence slots in dependency order.

**Key files:** [`internal/generator/generator.go`](../../backend/internal/generator/generator.go), [`internal/generator/fill.go`](../../backend/internal/generator/fill.go), [`internal/generator/budget.go`](../../backend/internal/generator/budget.go)

The generator splits quiz creation into three parts: selecting eligible grammar forms, filling slots in verb-first dependency order, and enforcing nesting budgets and cycle safety.

```mermaid
flowchart LR
    subgraph gen["generator.go"]
        Filter["`Filter & Sample
        Forms`"]
    end
    subgraph fill["fill.go"]
        Units["`Build Fill
        Units`"]
        Pick["`1. Filter &
        Pick Driver
        Verb`"]
        Dep["`2. Fill
        Dependent Nouns`"]
        Order["`Reassemble
        0..n-1`"]
        Units --> Pick --> Dep --> Order
    end
    subgraph budget["budget.go"]
        Cost["`Cost Lookahead
        & Cycle Checks`"]
    end

    Filter --> Units
    Filter -.->|"can fill?"| Cost
    Pick -.->|"verb budget"| Cost
    Dep -.->|"nested budget"| Cost
```
*Quiz generation flow across `generator.go`, `fill.go`, and `budget.go` inside `internal/generator/`.*

Each quiz request flows from form filtering into two-pass slot expansion while checking nesting budgets at every step.

##### Form Selection & Seeding (`generator.go`)
- **Repeatable quiz seeds:** `Generate` creates a seeded `PCG` (Permuted Congruential Generator) from the request seed and derives a separate seed per item. The same dataset and seed always produce the exact same quiz for testing and review.
- **Up-front form filtering:** `filterForms` narrows the snapshot's forms to the requested JLPT level, topics, and quiz types. It also calls `formCanFill` to drop any form that cannot fit inside the nesting limits from `NestingPolicy.ForLevel`, so `Generate` never picks an unfillable form.

##### Two-Pass Slot Filling (`fill.go`)
Because Japanese places verbs at the end of a clause (SOV order), naive left-to-right filling would pick an object or subject noun before knowing which verb governs it. `fillFormRecursive` therefore expands each form in two passes:

1. **Pick driver verbs that fit the budget:** `buildFillUnits` groups each driver verb with the nouns that depend on it, and `fillDriverGroup` picks a verb first to guide noun choices. Before picking, it checks the remaining nesting budget with `driverVerbMinCost` and skips any verb whose noun options cannot fit. For example, if no nesting budget remains, it skips a verb whose only matching nouns are nested clauses.
2. **Fill dependent nouns and restore sentence order:** `fillDriverGroup` fills each dependent noun via `fillSlotWithPools` using the chosen verb's narrowed pool, reserving nesting budget so earlier slots never starve later ones. For example, picking `はく` limits the object noun to footwear like `くつ`, while picking `着る` limits it to clothing like `シャツ`. Once every unit is filled, `fillFormRecursive` lays the results back into the sentence's original `0..n-1` order so downstream blanking needs no collocation logic.

##### Nesting Budgets & Cycle Safety (`budget.go`)
Nested grammar clauses make sentences more varied, such as putting `N1のN2` inside another noun slot, but unchecked nesting creates unreadably long sentences or infinite loops. `budget.go` guards every expansion with three checks:

- **Two complementary limits:** `MaxDepth` caps how deeply clauses can stack inside one another, while `MaxNestedSlots` caps the total number of nested clauses across the whole sentence. Together, they stop both deep chains and wide sentences where every slot expands at once.
- **Ancestor cycle blocking:** `appendAncestor` and `isAncestorTemplate` track every active outer template ID along the current recursion branch and block candidates from reusing any ancestor template. For example, `N1のN2` cannot nest another `N1のN2` directly or indirectly through another template.
- **Suffix budget reservation:** `computeUnitSuffixMinCosts` and `computeDepSuffixMinCosts` calculate the minimum nested expansions needed by later units and later dependent nouns before filling earlier ones. Optional nested expansions on an earlier slot therefore cannot spend budget that a later mandatory grammar-only slot needs to finish.

#### Conjugation Engine
**Purpose:** Compiles YAML conjugation specs into Go lookup tables at build time and inflects words with furigana alignment at request time.

**Key files:** [`internal/conjugation/engine.go`](../../backend/internal/conjugation/engine.go), [`internal/conjugation/bundle.go`](../../backend/internal/conjugation/bundle.go), [`internal/conjugation/furigana.go`](../../backend/internal/conjugation/furigana.go), [`internal/conjugation/generate.go`](../../backend/internal/conjugation/generate.go), [`internal/conjugation/cmd/genrules/main.go`](../../backend/internal/conjugation/cmd/genrules/main.go)

Conjugation rules are compiled from all three `spec/` YAML files at build time so the backend performs zero runtime YAML parsing and guarantees parity with shared rules.

```mermaid
flowchart LR
    Specs["`spec/forms,
    steps & rules
    (.yaml)`"] -->|"go generate"| Rules["rules_gen.go"]
    In["`word, reading,
    role, class,
    Bundle`"] --> Val["Validate input"]
    subgraph conj["conjugation/"]
        Rules --> Val
        Val --> Steps["Resolve steps"]
        Steps --> Apply["Apply rules"]
        Apply --> Split["Split furigana"]
    end
    Split --> Out["`Result {Surface
    Reading,
    Segments}`"]
```
*Build-time rule codegen and runtime conjugation pipeline from input validation to furigana alignment.*

- **Compile rules at build time:** `cmd/genrules` bakes [`spec/forms.yaml`](../../spec/forms.yaml), [`spec/conjugation/steps.yaml`](../../spec/conjugation/steps.yaml), and [`spec/conjugation/rules.yaml`](../../spec/conjugation/rules.yaml) into `rules_gen.go` so runtime needs no YAML parsing.
- **Chain inflection steps:** `Conjugate` validates the word and target bundle, then applies ordered rule steps in sequence to handle compound forms cleanly.
- **Keep readings and hints consistent:** `SplitFurigana` aligns kanji to kana readings, while `HintLabel` formats target form labels from the same compiled rules.

#### Blanker
**Purpose:** Turns a complete sentence into a quiz question by hiding one quizzable slot and building multiple-choice distractors or typed-mode hints.

**Key files:** [`internal/blanker/blanker.go`](../../backend/internal/blanker/blanker.go)

1. **Isolate blank selection:** `Blank` picks one quizzable slot with a salted seed offset so blanking changes never alter sentence generation.
2. **Simplify sentence rendering:** Merging adjacent plain-text segments without furigana keeps client rendering simple and uniform.
3. **Build unambiguous options:** For `form` blanks, `Blank` attaches a dictionary hint; in `multiple_choice` mode, it avoids valid sibling particles and conjugates alternate forms of the same word to build up to 4 choices.

```mermaid
---
config:
  layout: elk
---
classDiagram
    class GeneratedItem {
        +Form: *content.Form
        +Seed: int64
        +Slots: []FilledSlot
    }
    class BlankedItem {
        +FormID: string
        +Seed: int64
    }
    class Segment {
        +Text: string
        +Ruby: string
        +BlankID: string
    }
    class BlankSpec {
        +ID: string
        +Type: string
        +Answer: string
        +AnswerKana: string
    }
    class BlankHint {
        +DictionaryForm: string
        +DictionaryReading: string
        +TargetLabel: string
    }
    class Choice {
        +Surface: string
        +Reading: string
    }
    class RubySegment {
        +Text: string
        +Ruby: string
    }


    GeneratedItem --> BlankedItem : Blank()
    BlankedItem "1" o--> "*" Segment : Segments
    BlankedItem "1" o--> "1" BlankSpec : Blanks
    BlankSpec "1" o--> "0..1" BlankHint : Hint
    BlankSpec "1" o--> "*" Choice : Choices
    BlankSpec "1" o--> "*" RubySegment : AnswerSegments
    BlankHint "1" o--> "*" RubySegment : DictionarySegments
    Choice "1" o--> "*" RubySegment : Segments
```
*Stage output transition from `GeneratedItem` to `BlankedItem` with `RubySegment` arrays placing readings above kanji.*
*Note: `FilledSlot` fields on `GeneratedItem` are omitted; `BlankHint` is populated only for `form` blanks and `Choices` only in `multiple_choice` mode.*

## Testing & Verification

**Strategy & isolation:** 
- Co-located Go `*_test.go` files use small in-package fakes (no mocking frameworks) and injected fake clocks (`mgr.now`) so TTL tests never sleep. 
- Tests also run explicit seed sweeps and validate directly against `spec/` CSVs and OpenAPI schemas via `kin-openapi`. 
- `TestPostgresIntegrationSeedV1` self-skips when `BACKEND_TEST_DB_URL` is unset.

| Layer / Focus | Test File(s) | What It Guards Against |
|---|---|---|
| **Config validation** | [`config_test.go`](../../backend/internal/config/config_test.go) | Misparsed environment variables, silent invalid defaults, and environment leakage across tests. |
| **Conjugation golden, unit & furigana** | [`golden_test.go`](../../backend/internal/conjugation/golden_test.go), [`engine_test.go`](../../backend/internal/conjugation/engine_test.go), [`furigana_test.go`](../../backend/internal/conjugation/furigana_test.go) | Divergence from the 318 `spec/` golden rows, misaligned ruby readings on kana/compounds, and panics on reserved or malformed inputs. |
| **Conjugation fuzz & benchmarks** | [`fuzz_test.go`](../../backend/internal/conjugation/fuzz_test.go), [`bench_test.go`](../../backend/internal/conjugation/bench_test.go) | Slice out-of-bounds panics on malformed UTF-8 or short stems, and hot-path allocation regressions. |
| **Snapshot loader & manager** | [`snapshot_test.go`](../../backend/internal/content/snapshot_test.go), [`collocations_test.go`](../../backend/internal/content/collocations_test.go), [`manager_test.go`](../../backend/internal/content/manager_test.go) | Corrupt DB datasets overwriting healthy live snapshots, `-race` swap bugs, stuck `nil` cold starts, and redundant Lambda DB polls. |
| **Generator & blanker** | [`generator_test.go`](../../backend/internal/generator/generator_test.go), [`budget_test.go`](../../backend/internal/generator/budget_test.go), [`collocations_test.go`](../../backend/internal/generator/collocations_test.go), [`blanker_test.go`](../../backend/internal/blanker/blanker_test.go) | Non-deterministic seeds, unbounded recursion depth, ambiguous distractors, and `typed` mode leaking choices. |
| **HTTP API & OpenAPI contract** | [`handler_test.go`](../../backend/internal/api/handler_test.go) | Wire-level drift from `spec/openapi/quiz-api.v1.yaml` (200/400/404/503 plus RFC 7807 errors) and CORS wildcard bypasses. |
| **Serverless Lambda adapter** | [`main_test.go`](../../backend/cmd/lambda/main_test.go) | Broken API Gateway v2 proxy wiring, unbounded serverless connection pools, and missing 503 degradation on DB outages. |
| **Postgres integration** | [`integration_test.go`](../../backend/internal/api/integration_test.go) | Broken `sqlc` queries, `backend_reader` permission denials, and end-to-end DB-to-HTTP contract mismatches on `seed-v1`. |

**CI-only & static gates:** `ci-backend.yml` checks generated-code drift (`go generate` plus `sqlc generate` with `git diff --exit-code`) and runs `go vet` and `golangci-lint`. It also runs `go test -count=1 -race` against `postgres:17`, and builds both binaries plus the container image.

For exact run commands, see [Testing & Verification in README.md](../../backend/README.md#testing--verification).

## Implemented Features

| ID | Feature | Key files / entry points | Added in |
|---|---|---|---|
| `BE-01` | Compile `spec/` rules and inflect with furigana ([diagram](#conjugation-engine)) | [`internal/conjugation/engine.go`](../../backend/internal/conjugation/engine.go), [`internal/conjugation/furigana.go`](../../backend/internal/conjugation/furigana.go) | WP4 |
| `BE-02` | Cache `live` `content.*` snapshot in `atomic.Pointer` with rule checks ([diagram](#the-in-memory-cache-contentmanager)) | [`internal/content/manager.go`](../../backend/internal/content/manager.go), [`internal/content/loader.go`](../../backend/internal/content/loader.go) | WP5 |
| `BE-03` | Generate seeded quizzes with recursive nested slots | [`internal/generator/generator.go`](../../backend/internal/generator/generator.go) | WP5 |
| `BE-04` | Blank particle/form slots with distractors and hints ([diagram](#blanker)) | [`internal/blanker/blanker.go`](../../backend/internal/blanker/blanker.go) | WP5 |
| `BE-05` | Serve `/v1/health`, `/v1/meta`, and `/v1/quizzes` ([diagram](#quiz-request-lifecycle)) | [`internal/api/server.go`](../../backend/internal/api/server.go) | WP5 |
| `BE-06` | Run local HTTP server (`cmd/api`) with background polling ([diagram](#startup--snapshot-reload-lifecycle)) | [`cmd/api/main.go`](../../backend/cmd/api/main.go) | WP5 |
| `BE-07` | Run AWS Lambda entrypoint (`cmd/lambda`) with lazy snapshot refresh ([diagram](#local-vs-serverless-entrypoints)) | [`cmd/lambda/main.go`](../../backend/cmd/lambda/main.go) | #3 |
| `BE-08` | Load symmetric `VocabPool` and `GrammarPool` tables with cached `(vocabPoolID, bundleID)` validation | [`internal/content/snapshot.go`](../../backend/internal/content/snapshot.go), [`internal/content/validate.go`](../../backend/internal/content/validate.go), [`internal/content/loader.go`](../../backend/internal/content/loader.go) | #44 |
| `BE-09` | Enforce per-item nesting budget (`MAX_NESTED_SLOTS`), ancestor-template cycle blocking, and `NestingPolicy` | [`internal/generator/generator.go`](../../backend/internal/generator/generator.go), [`internal/generator/budget.go`](../../backend/internal/generator/budget.go), [`internal/config/config.go`](../../backend/internal/config/config.go), [`internal/api/server.go`](../../backend/internal/api/server.go) | #46 |
| `BE-10` | Load `slot_collocation_pools`, enforce five snapshot invariants, and fill collocated slots driver-first ([diagram](#quiz-generator)) | [`internal/content/collocations.go`](../../backend/internal/content/collocations.go), [`internal/content/loader.go`](../../backend/internal/content/loader.go), [`internal/generator/fill.go`](../../backend/internal/generator/fill.go), [`internal/generator/budget.go`](../../backend/internal/generator/budget.go) | #65 |
| `BE-11` | Emit `RubySegment` arrays placing readings only above kanji on blank answers, choices, and dictionary hints ([diagram](#blanker)) | [`internal/blanker/blanker.go`](../../backend/internal/blanker/blanker.go), [`internal/api/server.go`](../../backend/internal/api/server.go) | #56 |
