---
name: doc-fidelity
description: Verify that developer guides, architecture docs, and Mermaid diagrams reflect actual source code 100% without falsified flows.
---

# Documentation Fidelity

Run this skill whenever authoring or updating developer guides, architecture docs, or PR workflow diagrams.
Documentation must let a human reviewer cross-reference the code and understand inner workings in ~10 minutes.

## Core Invariant

Documentation must never lie about the actual implementation.
Code accuracy must always be maintained along with visual neatness, node budgets, or prose compression.

## Hard Rules

### 1. Zero Falsified Flows
- Match every diagram arrow to a real function call, data dependency, or runtime boundary.
- Preserve exact execution order from the orchestrator or entrypoint code.
- Show multi-pass modules wherever they actually run (for example, validating inputs up front and outputs at the end).
- Never invent, reverse, or drop edges to make a diagram look linear or compact.

### 2. Allow Clean Abstractions
- **Abstractions are allowed:** Collapse stage internals into one overview box, group similar subclasses in prose, and omit routine helpers.
- **Never equate detail with accuracy:** Omit hex colors, layout units, internal constants, and widget lists from architectural prose.
- Keep all external inputs, outputs, and execution order of every grouped box 100% accurate.
- Add an explicit note whenever a diagram omits subclasses, fields, or branches.
- Example: `*Only selected subclasses of TemplateSlot are shown.*`

### 3. Mandatory Code-Trace Audit
Before finishing any documentation change, read the real source files directly.
Never copy diagrams or flow descriptions from older docs on trust.

1. Open the orchestrator or entrypoint file (such as `cli.py`, `build.py`, `main.go`, or `App.tsx`).
2. Trace every stage, call, and data handoff line-by-line against your diagrams and numbered steps.
3. Confirm every cited file path, module, function, class, and field exists with its stated behavior.
4. Confirm every stage-scoped model diagram shows fields created in that stage and notes fields populated later.
