---
name: code-documentation
description: Write clear, human-readable docstrings and doc comments for Python, Go, and TypeScript functions, types, and modules.
---

# Code Documentation

> **LuckyBenkyou note:** Adapted from `eduardo-sl/go-agent-skills` (`go-documentation`, MIT), `inthhq/agent-skills` (`tsdoc-jsdoc-authoring`, MIT), and Google Python Style.

Apply these rules whenever adding or updating docstrings, doc comments, or inline comments in handwritten code.

## Authority Delegation

- **Prose style and anti-filler:** Follow [`writing-clearly-and-concisely`](../writing-clearly-and-concisely/SKILL.md).
- **READMEs, dev-guides, and diagrams:** Follow [`doc-gardening`](../doc-gardening/SKILL.md).
- **Code structure and language idioms:** Follow [`coding-standards`](../coding-standards/SKILL.md).

## Core Principles

- **Explain contract and intent:** Document purpose, invariants, side effects, and edge cases. Never restate the identifier name.
- **Do not duplicate types:** Let Python annotations, Go types, and TypeScript signatures own parameter and return types.
- **Describe HEAD only:** Omit PR numbers, author notes, and history narratives such as "previously" or "now uses".
- **Keep inline comments sparse:** Add inline `//` or `#` comments only for non-obvious *why* constraints.

## Coverage Scope

- **Required (mechanically enforced):** Document all exported or public functions, methods, classes, types, interfaces, and packages or modules.
- **Recommended:** Document non-trivial internal helpers that hide domain invariants, concurrency rules, or fallback chains.
- **Skip:** Skip trivial one-line wrappers, test functions, mocks, and generated code.

## Language References (Load On Demand)

Load only the reference matching the component you are editing:

- **Go (`backend/`):** [`references/go.md`](references/go.md)
- **Python (`data-pipeline/`):** [`references/python.md`](references/python.md)
- **TypeScript (`apps/`, `packages/`):** [`references/typescript.md`](references/typescript.md)

**Generated-code exclusion:** Never hand-edit `backend/internal/api/gen/`, `backend/internal/conjugation/rules_gen.go`, `backend/internal/store/`, or `packages/api-client/src/gen/`.

## Self-Review Pass (Before Verification)

- **Exports covered:** Does every new or changed public symbol have a matching doc comment or docstring?
- **Contract over mechanics:** Does each comment explain *what* and *why* rather than repeating line-by-line code?
- **No duplicated types:** Did you omit redundant inline type annotations already present in the signature?
- **HEAD-only accuracy:** Is every comment accurate at `HEAD` without stale references or history notes?
- **Generated files untouched:** Did you leave all generated directories and files unmodified?
