---
name: mermaid-diagrams
description: Create clear, uncluttered, GitHub-compatible Mermaid diagrams for architecture, sequence flows, class models, database schemas, and state machines.
---

# Mermaid Diagrams

Create version-controlled software diagrams directly inside Markdown. Keep diagrams focused, accurate, and easy to scan.

## Allowed Diagram Types

Use only diagram types that GitHub Markdown renders reliably:

| Type | Keyword | Use For |
|---|---|---|
| Flowchart | `flowchart TD` or `flowchart LR` | System architecture, data flow, decision logic |
| Sequence | `sequenceDiagram` | Request lifecycles, API calls, component handoffs |
| Class | `classDiagram` | Domain models, interfaces, object relationships |
| Entity-Relationship | `erDiagram` | Database tables, keys, cardinality |
| State | `stateDiagram-v2` | Lifecycle states and transitions |

## Syntax & Error-Prevention Rules

- **Declare type first:** Start every block with the exact diagram keyword.
- **Quote special characters:** Wrap labels containing parentheses, slashes, or punctuation in double quotes, e.g. `A["API (Go)"]`.
- **Avoid reserved IDs:** Never use `end`, `subgraph`, or `class` as unquoted node IDs; use `endNode` or `end_step`.
- **Balance blocks:** Close every `subgraph`, `alt`, `else`, `opt`, and `loop` block with `end`.
- **Use accurate sequence arrows:** `->>` for sync calls, `-->>` for responses, `--x` for failed or dropped calls, `-)` for async.
- **Escape comments:** Use `%%` for comments and avoid `{}` inside comment text.

### Quick Examples

```mermaid
sequenceDiagram
    participant Client
    participant API as backend/api
    Client->>API: POST /v1/quizzes
    API-->>Client: 201 Created
```
*Example sequence diagram showing a client request to the backend API.*

```mermaid
flowchart LR
    DP["data-pipeline/"] --> DB[("Supabase Postgres")]
    DB --> BE["backend/"]
```
*Example flowchart showing data flow from the pipeline through Postgres to the backend.*

## LuckyBenkyou Addendum

- **Use diagrams liberally:** Add a diagram whenever introducing a new concept, component interaction, or lifecycle.
- **Clarity budget:** Show one concept per diagram with roughly 12 nodes maximum. Split larger systems into an overview diagram plus detail diagrams.
- **Use real names:** Label nodes with real repository component, package, or file names rather than generic placeholders.
- **Caption every diagram:** Place a single-sentence caption (20 words or fewer) directly below each diagram explaining what it shows.

> **LuckyBenkyou note:** Adapted from `softaworks/agent-toolkit` (`skills/mermaid-diagrams`, MIT License, Copyright (c) 2026 Leonardo Flores).
