# Go Doc Comments (`backend/`)

Apply these rules alongside [`SKILL.md`](../SKILL.md) when editing handwritten Go under `backend/`.

## Exported Declarations & Packages

- **Symbol prefix:** Start every exported type, func, method, const, and var comment with `// SymbolName ...`.
- **Sentence punctuation:** Write complete sentences and end each sentence with a period.
- **Package comments:** Add `// Package <name>` (or `// Command <name>` for `main`) in `doc.go` or the primary file.

## Idiomatic GoDoc Syntax

- **Doc links:** Reference other symbols with bracketed GoDoc links such as `[Type.Method]`.
- **Deprecations:** Mark deprecated symbols with a `// Deprecated: ...` paragraph explaining the replacement.
- **No JSDoc tags:** Never write `@param`, `@returns`, or `@throws` inside Go comments.

## Contracts & Concurrency

- **Sentinel errors and defaults:** Document returned sentinel errors (`errors.Is`) and `nil` fallback behavior.
- **Determinism:** Document PRNG seeding and canonical sorting invariants where reproducibility matters.
- **Concurrency:** State lock-free reads (`atomic`), mutex serialization, or `context.Context` cancellation rules clearly.

## Tooling & Exclusions

- **Linter alignment:** Follow `golangci-lint` (`revive` exported/package-comments and `godot`) alongside `go vet ./...`.
- **Generated-code exclusion:** Leave `internal/api/gen/`, `internal/conjugation/rules_gen.go`, and `internal/store/` untouched.
- **Tests excluded:** Skip GoDoc enforcement on `*_test.go` files.
