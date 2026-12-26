# LuckyBenkyou Developer Guide

This guide explains how LuckyBenkyou's components connect and how requests flow across boundaries. Deep implementation details and feature logs live in [`docs/dev-guides/`](dev-guides/).

## System Overview

LuckyBenkyou splits offline linguistic preprocessing (Python) from runtime quiz assembly and conjugation (Go). Shared contracts in [`spec/`](../spec/README.md) bind Python, Go, and TypeScript.

```mermaid
flowchart TD
    OpenJLPT["OpenJLPT"] --> DP["`data-pipeline/
    (Python)`"]
    Spec["`spec/
    (Contracts &
    Rules)`"] --> DP
    Spec --> BE["`backend/
    (Go)`"]
    Spec --> APIClient
    APIClient -->|"types"| QuizCore
    DP -->|"staging -> live"| DB[("`supabase/
    (Postgres)`")]
    DB -->|"snapshot"| BE
    subgraph Pkgs["packages/"]
        APIClient["api-client/"]
        QuizCore["quiz-core/"]
        SketchKit["sketch-kit/"]
    end
    subgraph Clients["apps/"]
        Web["web/ (React)"]
        Mob["mobile/ (Expo)"]
    end
    BE -->|"REST /v1/*"| APIClient
    APIClient --> Clients
    QuizCore --> Clients
```
*High-level LuckyBenkyou architecture across offline preprocessing, database, runtime API, shared packages, and clients.*

- **Contracts (`spec/`):** Defines feature bundles, JSON schemas, conjugation rules, and the OpenAPI v1 spec.
- **Pipeline (`data-pipeline/`):** Cleans vocabulary, expands grammar templates, and promotes `content.*` datasets.
- **Database (`supabase/`):** Hosts versioned `content.*` tables, least-privilege roles, and atomic promotion functions.
- **Backend (`backend/`):** Serves REST endpoints, samples seeded quizzes, conjugates words, and blanks slots.
- **Shared Packages (`packages/`):** Provides generated OpenAPI types (`api-client/`), pure quiz helpers (`quiz-core/`), and hand-drawn design primitives (`sketch-kit/`).
- **Clients (`apps/`):** Renders quizzes in React (`web/`) and Expo (`mobile/`).

## How Grammar Patterns & Quizzes Work

- **Grammar templates & slots:** Each grammar pattern is a sentence template with fixed words, particles, and open word slots like nouns or verbs.
- **Feature bundles:** Every slot carries grammatical features such as tense, polarity, or politeness, instead of raw strings.
- **Offline grammaticality:** The pipeline filters vocabulary pools, resolves nested grammar candidates, and marks sibling distractors before data reaches Postgres.
- **Runtime conjugation & blanking:** The backend picks a template, conjugates each slot's word using compiled rules, and blanks the tested target.

Worked example (`n1-wo-v1`, `N1をV1`):
- **Template & pools:** `n1-wo-v1` pairs a bare noun slot (`N1`), particle `を`, and a transitive verb slot (`V1`, varied by tense). Offline pools restrict `N1` to nouns (`水`, `本`) and `V1` to transitive verbs (`飲む`, `読む`), excluding intransitive verbs.
- **Valid sentence assembly:** At runtime, `backend/` picks `水` + `を` + `飲む` and conjugates `飲む` to past plain (`飲んだ`) using compiled `spec/` rules to form `水を飲んだ`.
- **Quiz blanking:** 
    - A **particle** quiz blanks `を` (`水＿＿飲んだ`) and excludes valid sibling particles from wrong choices. 
    - A **form** quiz blanks `飲んだ` (`水を＿＿`), adds a dictionary/form hint (`飲む`, past plain), and serves `multiple_choice` distractors or a `typed` input.

## Key Architectural Properties

- **Grammaticality is decided offline.** `data-pipeline/` evaluates slot constraints, builds shared `vocab_candidate_pools` and `grammar_candidate_pools`, and detects sibling `excluded_distractors`. `backend/` never re-derives grammar rules.
- **In-memory content snapshot.** `backend/` loads the `live` `dataset_version` into memory and swaps it atomically on version change. Quiz generation needs zero database round-trips.
- **Rule-table runtime conjugation.** Conjugation rules live in [`spec/conjugation/`](../spec/conjugation/rules.yaml). `data-pipeline/` validates bundles against `spec/forms.yaml` and `supported_classes` in `spec/conjugation/rules.yaml`, while `backend/` compiles `forms.yaml`, `steps.yaml`, and `rules.yaml` via `go generate`.
- **Seeded reproducibility.** Each quiz item is uniquely determined by `(dataset_version, form_id, seed)`. This supports deterministic testing and future server-side grading.

## Cross-Component Quiz Flow

```mermaid
sequenceDiagram
    participant Client as apps/web/<br/>or apps/mobile/
    participant API as backend/
    participant DB as supabase/<br/>(content.*)

    API->>+DB: Load live<br/>dataset_version
    DB-->>-API: Content snapshot
    Client->>+API: POST /v1/quizzes<br/>(level, topics,<br/>seed)
    API-->>-Client: 200 OK (Quiz JSON)
```
*Cross-component boundary showing offline snapshot loading from Postgres and in-memory quiz serving.*

- **Snapshot Sync:** `backend/` loads the `live` `content.*` dataset from `supabase/` at startup, via `cmd/api` polling or `cmd/lambda` lazy request checks.
- **Quiz Serving:** `backend/` handles `POST /v1/quizzes` from memory with zero database round-trips.
- **Internal Details:** See [Quiz Request Lifecycle in `docs/dev-guides/backend.md`](dev-guides/backend.md#quiz-request-lifecycle) for handler, generator, conjugator, and blanker steps.

## Components

### Data Pipeline & Database
`data-pipeline/` fetches OpenJLPT vocabulary, expands raw templates into standard feature bundles, computes pools and nested candidates, and validates against `spec/`. It loads versioned rows into Postgres `content.*` staging and promotes them atomically.
See [`docs/dev-guides/data-pipeline.md`](dev-guides/data-pipeline.md) and [`docs/data-model.md`](data-model.md).

### Backend & Conjugation Engine
`backend/` serves `/v1/health`, `/v1/meta`, and `/v1/quizzes` via `cmd/api` locally or `cmd/lambda` in production. Its conjugation engine compiles `spec/` form and conjugation rules at codegen time and validates snapshots on load.
See [`docs/dev-guides/backend.md`](dev-guides/backend.md).

### Frontend & Shared Packages
`apps/web/` (React + Vite) and `apps/mobile/` (Expo) share generated OpenAPI types in `packages/api-client/` and pure session/grading helpers in `packages/quiz-core/`. Both apps support mock/offline modes when the Go API is not running.
See [`docs/dev-guides/apps.md`](dev-guides/apps.md).

### Shared Contracts
[`spec/`](../spec/README.md) is the read-only contract boundary across Python, Go, and TypeScript. Changes follow [ADR 0012](adr/0012-contract-change-process.md) and are validated with `just spec-check`.

- **Feature & form vocabulary ([`spec/forms.yaml`](../spec/forms.yaml)):** Defines standard grammatical feature bundles, `bundle_id` ordering, allowed shapes per part of speech, and form aliases so pipeline expansion and backend conjugation speak one language.
- **Data schemas ([`spec/schemas/`](../spec/schemas/)):** JSON Schemas (`grammar-template.schema.json`, `filled-grammar.schema.json`) enforce the exact structure of raw templates and pipeline build artifacts before anything reaches Postgres.
- **Conjugation rules & golden table ([`spec/conjugation/`](../spec/conjugation/)):** Data-driven `rules.yaml`, `steps.yaml`, and 318 golden CSV rows enforce identical Japanese inflections between Python's contract checker and Go's generated conjugation engine.
- **REST API contract ([`spec/openapi/quiz-api.v1.yaml`](../spec/openapi/quiz-api.v1.yaml)):** OpenAPI 3.0.3 schema generating Go server types (`oapi-codegen`) and TypeScript client types (`openapi-typescript`) while validating live backend HTTP responses.

## Verification Across Boundaries

Because `spec/` binds Python, Go, and TypeScript, drift between schemas, generated code, SQL migrations, and documentation must fail CI before merge.

| Boundary / Gate | Authority | What It Verifies |
|---|---|---|
| **Contract integrity** | [`spec/scripts/check_spec.py`](../spec/scripts/check_spec.py) | Validates YAML/JSON schemas, example templates and output cross-references, OpenAPI `$ref` integrity, and runs a reference Python interpreter over all 318 golden conjugation rows. |
| **Path-filtered CI** | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) | Runs affected component workflows (`ci-spec`, `ci-db`, `ci-pipeline`, `ci-backend`, `ci-js`) plus always-on `ci-docs` (`scripts/check_docs.py`, which also enforces PR Mermaid diagrams), gated by `ci-gate`. |
| **Component suites** | [Database](data-model.md#local-seed--schema-verification), [Pipeline](dev-guides/data-pipeline.md#testing--verification), [Backend](dev-guides/backend.md#testing--verification), [Apps](dev-guides/apps.md#testing--verification) | Verifies least-privilege Postgres roles, offline pipeline builds, `-race`-checked Go handlers, and mocked browser/mobile quiz flows. |

For local commands (`just spec-check`, `just test`, `just lint`, `just docs-check`), see [Quickstart in README.md](../README.md#quickstart).
