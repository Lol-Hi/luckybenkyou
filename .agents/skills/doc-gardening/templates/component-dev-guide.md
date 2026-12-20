# <Component Name> Developer Guide

<!--
  Goal: A human reviewer can cross-reference this guide with the source code and understand inner workings in ~10 minutes.
  Rules:
  - Trace actual orchestrator/entrypoint code line-by-line before writing (see .agents/skills/doc-fidelity/SKILL.md).
  - Never alter call order, drop edges, or collapse multi-pass stages for visual neatness.
  - Lead with WHY and WHAT FOR before naming functions or fields; cut internal trivia (stdlib helpers, constants, routine exceptions).
  - Write in simple English first and explain unavoidable domain terms inline (<=35 words/sentence, <=4 sentences/paragraph).
  - Do not repeat diagram fields or table rows in prose; phrase validation checks as guarantees against an explained contract.
  - Introduce each data model where it is first created; annotate fields populated later and show cross-model links in the populating stage.
-->

<!-- 1-2 short sentences on what this component does. Link back to ../docs/dev-guide.md. -->

## Overview

<!--
  Lead with one clean primary diagram that dictates this guide's organisational flow (keep overviews high-level; abstract stage internals into their own sections).
  Do NOT draw intermediate disk-file nodes (like data/raw/) in component flowcharts.
  A second overview diagram (such as a small, labeled dependency classDiagram) is optional—include it only if it adds a clean, uncluttered view.
  If included, sandwich the plain-English overview text between the two diagrams.
  State the chosen organisational flow explicitly in one sentence (for example: "This guide follows execution order / dual lifecycles / bottom-up dependency layers, matching the diagram above.").
-->

<!-- Name the coordinator/entrypoint file, then list each major stage or layer in real execution order. -->
- **<Stage A> (`path/a/`):** <!-- Plain-English role of this stage. -->
- **<Stage B> (`path/b/`):** <!-- Plain-English role of this stage. -->

## Sub-Components

<!--
  Order ### stages either by 
  - actual execution or call flow; or
  - architecture depth
  Use #### sub-stages for complex internal steps, or sub-components
  Archetype guide:
  - Data Pipeline (data-pipeline/): End-to-end stage flowchart, orchestrator order, and stage-scoped Input -> Steps -> Output models.
  - Backend Service (backend/): Package/interface dependency diagram (SnapshotProvider, Snapshot, GeneratedItem, BlankedItem, Result) plus two flows: startup/background snapshot sync (store -> content.Manager) and runtime request pipeline (POST /v1/quizzes -> generator -> conjugation -> blanker).
  - Frontend & Shared Packages (apps/ + packages/): App/package dependency diagram, shared domain/state models (quiz-core session state machine, api-client HTTP/error boundary, live vs. mock toggle), and screen/component tree contrasting web and mobile differences (MSW vs. mockApi.ts, <ruby> vs. native FuriganaSentence).
-->

### <Stage or Sub-Component Name>
**Purpose:** <!-- One plain-English sentence explaining what this stage does and why. -->

**Key files:** [`path/to/file`](path/to/file)

<!--
  For non-trivial transformation or core-logic stages, follow:
  1. Input model (stage-scoped classDiagram if first introduced here; explicitly note any omitted subclasses or fields).
  2. Numbered algorithm steps matching actual code execution order (cite exact functions/files).
  3. Output model (stage-scoped classDiagram showing fields populated by this stage + caveats or current tech debt).
-->

```mermaid
---
config:
  layout: elk
---
classDiagram
    class InputModel {
        +id: str
    }
    class OutputModel {
        +id: str
    }
    InputModel --> OutputModel : transforms
```
*Stage-scoped input and output models for this sub-component (≤20 words).*
*Note: Explicitly disclose any omitted subclasses, fields populated later, or temporary implementation caveats.*

1. <!-- Step 1 referencing the exact function and file in real call order. -->
2. <!-- Step 2 explaining what happens and why in simple English. -->

#### <Optional Sub-Stage Name>
**Purpose:** <!-- Use #### when a stage coordinates distinct internal steps. -->

**Key files:** [`path/to/subfile`](path/to/subfile)

- <!-- Concise implementation notes or numbered steps (<=35 words/sentence, <=4 sentences/paragraph; snippets <=15 lines only if needed). -->

## Key Flows

```mermaid
sequenceDiagram
    %% Use box transparent for component participants and activate/deactivate on every call.
    %% Keep message/participant lines <=20 chars; trace exact runtime calls against source code.
    participant Ext as External
    box transparent component/
        participant A as part-a
        participant B as part-b
    end
    Ext->>+A: Request
    A->>+B: Internal call
    deactivate B
    A-->>-Ext: Response
```
*One-sentence caption (≤20 words) explaining the end-to-end flow.*

- <!-- Bullet or numbered step per key interaction or participant role. -->

## Testing & Verification

See [Testing & Verification in README.md](README.md) for exact commands.
<!-- Add short notes on test strategy, fixtures, or invariants only if not covered in README.md. -->

## Implemented Features

| ID | Feature | Key files / entry points | Added in |
|---|---|---|---|
| `<PREFIX>-01` | <!-- Feature summary (link complex flows to their diagram above) --> | [`file`](file) | #PR |
