# LuckyBenkyou Developer Guide

<!--
  Short 1-2 sentence orientation pointing readers to component dev-guides for deep implementation details.
  Trace all cross-component boundaries and flows directly against code (see .agents/skills/doc-fidelity/SKILL.md).
  Keep overviews high-level: explain why boundaries exist in plain English, cut implementation trivia, and avoid noisy import spiderwebs.
-->

## System Overview

```mermaid
flowchart TD
    %% Use component subgraphs and Markdown strings with literal newlines (<=20 chars/line)
    %% Every arrow must reflect a real build-time or runtime dependency; split into overview + detail if needed.
    A["data-pipeline/"] --> DB[("supabase/")]
    DB --> B["backend/"]
    subgraph clients["Clients"]
        C["apps/web/"]
    end
    B --> C
```
*One-sentence caption (≤20 words) describing the system overview.*

- <!-- Bullet or numbered step per component role or interaction (≤35 words per sentence). -->
<!-- Optional: add a companion dependency classDiagram or contract boundary table if it clarifies cross-component coupling. -->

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

- <!-- Bullet per cross-component interaction; link to dev-guides/backend.md#quiz-request-lifecycle for internals. -->

## Components

### Data Pipeline & Database
<!-- Deeper summary of pipeline stages and schema boundaries. -->
See [`docs/dev-guides/data-pipeline.md`](dev-guides/data-pipeline.md) and [`docs/data-model.md`](data-model.md).

### Backend & Conjugation Engine
<!-- Deeper summary of request handling, generator, conjugator, and blanker. -->
See [`docs/dev-guides/backend.md`](dev-guides/backend.md).

### Frontend & Shared Packages
<!-- Deeper summary of web app, shared packages, and mobile plans. -->
See [`docs/dev-guides/apps.md`](dev-guides/apps.md).
