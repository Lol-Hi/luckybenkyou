# LuckyBenkyou Developer Guide

<!-- Short 1–2 sentence orientation pointing readers to component dev-guides for deep implementation details. -->

## System Overview

```mermaid
flowchart TD
    %% Replace with real components and data/contract boundaries (~12 nodes max)
    A["data-pipeline/"] --> DB[("supabase/")]
    DB --> B["backend/"]
    B --> C["apps/web/"]
```
*One-sentence caption (≤20 words) describing the system overview.*

## Key Architectural Properties

- <!-- Concise bullets covering core invariants (e.g., snapshot loading, runtime conjugation, contract boundaries). -->

## Quiz Request Lifecycle

```mermaid
sequenceDiagram
    participant Client as apps/web/
    participant API as backend/
    Client->>API: POST /v1/quizzes
    API-->>Client: 201 Created
```
*One-sentence caption (≤20 words) describing the end-to-end quiz request lifecycle.*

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
