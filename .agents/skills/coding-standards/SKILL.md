---
name: coding-standards
description: Enforce KISS, YAGNI, SLAP, happy-path control flow, deep modules, and language-specific idioms when writing, refactoring, or reviewing code.
---

# Coding Standards

> **LuckyBenkyou note:** Adapted from multica-ai/andrej-karpathy-skills (MIT), mattpocock/skills (codebase-design, MIT), affaan-m/everything-claude-code (MIT), and eduardo-sl/go-agent-skills (MIT).

Apply these standards whenever writing, refactoring, or reviewing handwritten code in LuckyBenkyou.

## Core Principles

- **KISS:** Write the simplest working solution. Reject clever, dense, or overly abstract code.
- **YAGNI:** Build only what is needed now. Avoid speculative abstractions, unused flags, and single-use hooks.
- **Surgical Scope:** Touch only code required for the task. Skip drive-by refactors in unrelated files.

## Abstraction & Structure

- **SLAP (Single Level of Abstraction):** Orchestrators read as *what* happens. Extracted helpers handle *how* each step works.
- **Deep Modules over Shallow Wrappers:** Extract a helper only when hiding real complexity behind a simpler interface. Avoid pointless two-line pass-through wrappers.
- **Focused Functions & Naming:** Choose intent-revealing names for functions and variables. Replace magic literals with named constants.
- **Avoid Boolean Flag Parameters:** Do not pass boolean flags that split function behavior. Split into two focused functions instead.

## Control Flow & Error Handling

- **Emphasize the Happy Path:** Place guard clauses and early returns at the top. Keep the primary success path unindented at the left margin.
- **Shallow Nesting:** Keep control-flow nesting at two or three levels maximum.
- **Fail Fast with Context:** Never silently swallow errors. Propagate or wrap errors with clear operational context.
- **Immutability by Default:** Prefer immutable bindings and pure helpers. Never mutate caller inputs unexpectedly.

## Language References (Load On Demand)

Load only the reference matching the component you are editing:

- **Go (`backend/`):** [`references/go.md`](references/go.md)
- **Python (`data-pipeline/`):** [`references/python.md`](references/python.md)
- **TypeScript (`apps/`, `packages/`):** [`references/typescript.md`](references/typescript.md)

**Generated-code exclusion:** Never hand-edit `backend/internal/api/gen/`, `backend/internal/conjugation/rules_gen.go`, `backend/internal/store/`, or `packages/api-client/src/gen/`.

## Self-Review Pass (Before Verification)

- **KISS / YAGNI:** Is this the simplest solution without speculative abstractions or drive-by edits?
- **SLAP:** Does every orchestrator stay at one abstraction level?
- **Left-Aligned Happy Path:** Do guard clauses exit early, keeping nesting within three levels?
- **Deep vs. Shallow:** Does every extracted helper hide real complexity rather than wrap two lines?
- **Explicit Errors & Names:** Are all errors handled with context and all names clear without magic literals?
