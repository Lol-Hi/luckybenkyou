# <Component Name> Developer Guide

<!--
  Goal: A human reviewer can cross-reference this guide with the source code and understand inner workings in ~10 minutes.
  Rules:
  - Trace actual orchestrator/entrypoint code line-by-line before writing (see .agents/skills/doc-fidelity/SKILL.md).
  - Never alter call order, drop edges, or collapse multi-pass stages for visual neatness.
  - Lead with WHY and WHAT FOR before naming functions or fields; cut internal trivia (stdlib helpers, constants, routine exceptions).
  - Keep UI and frontend notes high-level: document screen/state ownership and boundaries, not hex colors, pixel/dp sizes, font files, or widget lists.
  - Write in simple English first and explain unavoidable domain terms inline (<=35 words/sentence, <=4 sentences/paragraph).
  - Do not repeat diagram fields or table rows in prose; phrase validation checks as guarantees against an explained contract.
  - Introduce each data model where it is first created; annotate fields populated later and show cross-model links in the populating stage.
-->

<!-- 1-2 short sentences on what this component does. Link back to ../dev-guide.md. -->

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
  Use #### sub-stages for complex internal steps, or sub-components.
  Place sequence or activity flow diagrams directly inside the owning section or lifecycle heading (acting as both overview and visual divider).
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

1. <!-- Step 1 referencing the exact function and file in real call order. Disclose any omitted subclasses, fields populated later, or caveats in prose below the caption. -->
2. <!-- Step 2 explaining what happens and why in simple English. -->

#### <Optional Sub-Stage Name>
**Purpose:** <!-- Use #### when a stage coordinates distinct internal steps. -->

**Key files:** [`path/to/subfile`](path/to/subfile)

- <!-- Concise implementation notes or numbered steps (<=35 words/sentence, <=4 sentences/paragraph; snippets <=15 lines only if needed). -->

## Testing & Verification

<!--
  Explain WHY tests exist before linking to HOW to run them (keep this section diagram-free):
  1. Test strategy & isolation bullets (offline fixtures, fakes, deterministic seeds, no live network).
  2. Grouped coverage & invariants table (`Layer / Focus | Test File(s) | What It Guards Against`) phrased as regressions prevented rather than listing individual test function names.
  3. CI-only and static verification gates (dead-code checks, drift checks, live DB or E2E runs skipped locally).
  4. Closing link to README.md for exact run commands ("why before how").
-->

**Strategy & isolation:** 
<!-- Bullet points to explain how tests run offline and deterministically (fakes, frozen fixtures, seed sweeps). -->

| Layer / Focus | Test File(s) | What It Guards Against |
|---|---|---|
| <!-- Layer --> | [`path/to/test`](path/to/test) | <!-- Invariant or regression prevented --> |

**CI-only & static gates:** <!-- Note checks that CI runs beyond local `just test` (drift checks, dead-code tools, DB/E2E containers). -->

For exact run commands, see [Testing & Verification in README.md](README.md#testing--verification).

## Implemented Features

| ID | Feature | Key files / entry points | Added in |
|---|---|---|---|
| `<PREFIX>-01` | <!-- Feature summary (link complex flows to their diagram above) --> | [`file`](file) | #PR |
