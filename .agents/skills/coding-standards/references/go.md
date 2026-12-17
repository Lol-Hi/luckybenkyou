# Go Coding Standards (`backend/`)

Apply these idioms alongside [`SKILL.md`](../SKILL.md) when editing handwritten Go under `backend/`.

## Control Flow & Happy Path

- **Left-aligned happy path:** Handle errors and edge cases first with early returns.
- **No `else` after `return`:** Drop redundant `else` blocks when the `if` branch returns, continues, or breaks.

## Error Handling

- **Wrap with context:** Return `fmt.Errorf("action context: %w", err)` to preserve error chains.
- **Handle each error once:** Never log an error and also return it up the stack.
- **No `panic` in production:** Return explicit errors from handlers, stores, and conjugation helpers.

## Interfaces & Boundaries

- **Accept interfaces, return structs:** Keep function parameters flexible and return types concrete.
- **Consumer-owned small interfaces:** Define 1–3 method interfaces in the package that uses them.
- **Pass `context.Context` first:** Make `ctx context.Context` the first parameter on I/O, DB, and handler helpers.
- **Defensive copies:** Copy slices or maps at package boundaries when callers or callees might mutate them.

## Concurrency & Testing

- **No fire-and-forget goroutines:** Bound every goroutine's lifetime with `context.Context` and wait groups or error groups.
- **Table-driven tests:** Use `t.Run` subtests for conjugation cases, blanker edge cases, and handler validation.

## Tooling & Generated Code

- **Defer formatting & vetting:** Run `gofmt` and `go vet ./...` rather than manual style checks.
- **Never edit generated code:** Leave `internal/api/gen/`, `internal/conjugation/rules_gen.go`, and `internal/store/` untouched.
