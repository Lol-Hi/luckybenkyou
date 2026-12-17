# LuckyBenkyou Developer Guide

<!-- Short 1–2 sentence orientation pointing readers to component dev-guides for deep implementation details. -->

## System Overview

```mermaid
flowchart TD
    %% Use component subgraphs and Markdown strings with literal newlines (<=24 chars/line)
    A["data-pipeline/"] --> DB[("supabase/")]
    DB --> B["backend/"]
    subgraph clients["Clients"]
        C["apps/web/"]
    end
    B --> C
```
*One-sentence caption (≤20 words) describing the system overview.*

<!-- 2–3 sentences explaining key interactions, plus brief 1-line role bullets if roles are not covered below. -->

## Key Architectural Properties

- <!-- Concise bullets covering core invariants (e.g., snapshot loading, runtime conjugation, contract boundaries). -->

## Cross-Component Quiz Flow

```mermaid
sequenceDiagram
    participant Client as apps/web/
    participant API as backend/
    participant DB as supabase/

    API->>+DB: Load live snapshot
    deactivate DB
    Client->>+API: POST /v1/quizzes
    API-->>-Client: 200 OK (Quiz JSON)
```
*One-sentence caption (≤20 words) describing the cross-component quiz flow.*

<!-- 2–3 sentences explaining the cross-component boundary, linking to ../backend/dev-guide.md#quiz-request-lifecycle for internals. -->

## Components

### Data Pipeline & Database
<!-- Deeper summary of pipeline stages and schema boundaries. -->
See [`data-pipeline/dev-guide.md`](../data-pipeline/dev-guide.md) and [`docs/data-model.md`](data-model.md).

### Backend & Conjugation Engine
<!-- Deeper summary of request handling, generator, conjugator, and blanker. -->
See [`backend/dev-guide.md`](../backend/dev-guide.md).

### Frontend & Shared Packages
<!-- Deeper summary of web app, shared packages, and mobile plans. -->
See [`apps/web/dev-guide.md`](../apps/web/dev-guide.md).
