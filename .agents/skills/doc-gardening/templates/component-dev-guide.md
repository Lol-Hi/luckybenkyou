# <Component Name> Developer Guide

<!-- 1–2 short sentences on what this guide covers. Link back to ../docs/dev-guide.md. -->

## Overview

```mermaid
flowchart LR
    %% Wrap internal sub-components in subgraph comp["component/"] and drop repeated prefixes
    subgraph comp["component/"]
        A["sub-component-a"] --> B["sub-component-b"]
    end
    B --> Ext["external-target"]
```
*One-sentence caption (≤20 words) explaining how the sub-components connect.*

<!-- 2–3 sentences explaining how sub-components interact with each other and external components. -->

## Sub-Components

### <Sub-Component Name>
- **Purpose:** <!-- One sentence. -->
- **Key files:** [`path/to/file`](path/to/file)

<!-- Add a Mermaid diagram here if this sub-component introduces a new concept, followed by a caption and 2–3 sentence explanation. -->

<!-- Short implementation notes (≤20 words/sentence, ≤3 sentences/paragraph; snippets ≤15 lines only if needed). -->

## Key Flows

```mermaid
sequenceDiagram
    %% Use box transparent for component participants and activate/deactivate on every call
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
*One-sentence caption (≤20 words) explaining the flow.*

<!-- 2–3 sentences explaining key interactions, plus 1-line role bullets if roles are not covered under Sub-Components. -->

## Testing & Verification

See [Testing & Verification in README.md](README.md) for exact commands.
<!-- Add short notes on test strategy, fixtures, or invariants only if not covered in README.md. -->

## Implemented Features

| ID | Feature | Key files / entry points | Added in |
|---|---|---|---|
| `<PREFIX>-01` | <!-- Feature summary (link complex flows to their diagram above) --> | [`file`](file) | #PR |
