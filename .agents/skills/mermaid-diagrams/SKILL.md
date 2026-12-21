---
name: mermaid-diagrams
description: Create clear, uncluttered, GitHub-compatible Mermaid diagrams for architecture, sequence flows, class models, database schemas, and state machines.
---

# Mermaid Diagrams

Create version-controlled software diagrams directly inside Markdown. Keep diagrams focused, readable without clipped text, and paired with concise prose.

## Allowed Diagram Types

Use only diagram types that GitHub Markdown renders reliably:

| Type | Keyword | Use For |
|---|---|---|
| Flowchart | `flowchart TD` or `flowchart LR` | System architecture, data flow, decision logic |
| Sequence | `sequenceDiagram` | Request lifecycles, API calls, component handoffs |
| Class | `classDiagram` | Domain models, interfaces, object relationships |
| Entity-Relationship | `erDiagram` | Database tables, keys, cardinality |
| State | `stateDiagram-v2` | Lifecycle states and transitions |

## Label Wrapping & Line Budget

- **Line length:** Cap flowchart/state labels at 15 chars per line (20 for sequence messages) and 3 lines maximum.
- **No Mermaid notes:** Never use in-diagram `Note` or `note for` blocks; put caveats in the prose below the caption.
- **Flowcharts:** Use Markdown strings (`` "`Line 1`` + Enter + ``Line 2`" ``) with literal newlines, never `\n`.
- **Sequence & state diagrams:** Use `<br/>` for line breaks because sequence and state blocks do not parse Markdown backticks.
- **Quote punctuation:** Wrap labels with parentheses or slashes in quotes, e.g. `A["API (Go)"]`.

## Component Grouping

- **Flowcharts:** Wrap internal modules inside `subgraph comp["component/"] ... end` and drop the `component/` prefix on inner nodes.
- **Sequence diagrams:** Wrap internal participants inside `box transparent component/ ... end` and omit repeated prefixes on inner participants.

## Sequence Activation Bars

- **Require activation bars:** Add `activate`/`deactivate` (or `+/-` shorthand) on every active call and lifeline.
- **Return arrows optional:** Omit obvious return arrows when activation bars show scope, and always `deactivate` every opened lifeline.
- **Accurate arrows:** Use `->>` for sync calls, `-->>` for responses, `--x` for failures, and `-)` for async calls.

## Syntax Safety

- **Declare type first:** Start every block with the exact diagram keyword. Optional YAML frontmatter (`---\nconfig:\n  layout: elk\n---`) may precede it.
- **Avoid reserved IDs:** Never use `end`, `subgraph`, or `class` as unquoted node IDs.
- **Balance blocks:** Close every `subgraph`, `box`, `alt`, `opt`, and `loop` block with `end`.
- **Escape comments:** Use `%%` for comments and avoid `{}` inside comment text.

### Quick Examples

```mermaid
sequenceDiagram
    participant Client as Client
    box transparent backend/
        participant API as internal/api
        participant Gen as internal/generator
    end

    Client->>+API: POST /v1/quizzes
    API->>+Gen: Generate(req)
    deactivate Gen
    API-->>-Client: 200 OK
```
*Example sequence diagram showing component box grouping and activation bars.*

- **API (`internal/api`):** Receives `POST /v1/quizzes`, delegates to `internal/generator`, and returns `200 OK`.
- **Generator (`internal/generator`):** Assembles the quiz inside an active lifeline so return arrows stay optional.

```mermaid
flowchart LR
    subgraph dp["data-pipeline/"]
        Fetch["`fetch/
        openjlpt.py`"]
        Load["`load/
        postgres.py`"]
        Fetch --> Load
    end
    Load --> DB[("`supabase/
    content.*`")]
```
*Example flowchart showing subgraph grouping and wrapped Markdown-string labels.*

- **Grouping:** `data-pipeline/` wraps `fetch/openjlpt.py` and `load/postgres.py`, dropping the repeated folder prefix.
- **Boundary:** The external arrow shows where validated rows cross into `supabase/`.

## LuckyBenkyou Addendum

- **Accuracy first:** Follow [`doc-fidelity`](../doc-fidelity/SKILL.md). Code accuracy strictly overrides the ~12-node visual budget.
- **Abstract overviews:** Keep overview flowcharts high-level, and zoom into a stage's internal steps inside its own section.
- **Right diagram type:** Use `flowchart` for stage flows and `classDiagram` for data models (or small, labeled dependency maps—never import spiderwebs).
- **No disk-file nodes:** Show components, stages, external sources, and databases in component flowcharts, not intermediate files like `data/raw/`.
- **Cut clutter arrows:** Omit trivial or bidirectional clutter edges, and label only meaningful architectural relationships.
- **No duplicate associations:** Never list a relationship as both a class attribute and an association line in `classDiagram`.
- **Earn every diagram:** Skip trivial linear wrapper stacks and diagrams that only repeat a table.
- **Split rather than fake:** If an accurate diagram exceeds ~12 nodes, split into an overview and sub-stage detail diagrams.
- **Use real names:** Label nodes with real repository component, package, or file names.
- **Caption every diagram:** Place a single-sentence italicized caption (20 words or fewer) directly below each diagram.
- **Accompany with explanation:** Follow the caption with bullets, numbered steps, or a short lead-in explaining key roles.

> **LuckyBenkyou note:** Adapted from `softaworks/agent-toolkit` (`skills/mermaid-diagrams`, MIT License, Copyright (c) 2026 Leonardo Flores).
