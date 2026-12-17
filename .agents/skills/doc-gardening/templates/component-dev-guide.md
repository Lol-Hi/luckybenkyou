# <Component Name> Developer Guide

<!-- 1–2 short sentences on what this guide covers. Link back to ../docs/dev-guide.md. -->

## Overview

```mermaid
flowchart LR
    %% Show how sub-components connect (~12 nodes max)
    A["sub-component-a"] --> B["sub-component-b"]
```
*One-sentence caption (≤20 words) explaining how the sub-components connect.*

## Sub-Components

### <Sub-Component Name>
- **Purpose:** <!-- One sentence. -->
- **Key files:** [`path/to/file`](path/to/file)

<!-- Add a Mermaid diagram here if this sub-component introduces a new concept. -->

<!-- Short implementation notes (≤20 words/sentence, ≤3 sentences/paragraph; snippets ≤15 lines only if needed). -->

## Key Flows

```mermaid
sequenceDiagram
    %% Show main runtime or build flow
    participant A
    participant B
    A->>B: Action
    B-->>A: Result
```
*One-sentence caption (≤20 words) explaining the flow.*

## Testing & Verification

See [Testing & Verification in README.md](README.md) for exact commands.
<!-- Add short notes on test strategy, fixtures, or invariants only if not covered in README.md. -->

## Implemented Features

| ID | Feature | Key files / entry points | Added in |
|---|---|---|---|
| `<PREFIX>-01` | <!-- Feature summary (link complex flows to their diagram above) --> | [`file`](file) | #PR |
