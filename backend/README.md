# Backend (`backend/`)

Go HTTP service serving the LuckyBenkyou Quiz API. Loads the live `content` snapshot into memory, samples grammar forms and slot candidates deterministically from a seed, conjugates words at request time using rules generated from `spec/conjugation/`, and blanks target slots.

- `internal/conjugation/` is implemented in **WP4** (rule tables generated from `spec/forms.yaml`, `spec/conjugation/steps.yaml`, and `spec/conjugation/rules.yaml`).
- Remaining backend packages and HTTP server are implemented in **WP5**.

## Conjugation Engine (`internal/conjugation/`)

Regenerate `internal/conjugation/rules_gen.go` from `spec/`:

```sh
go generate ./internal/conjugation/...
```

Run tests, fuzzing, benchmarks, and static checks:

```sh
go test -race -v ./internal/conjugation/...
go test -fuzz=FuzzConjugate -fuzztime=5s ./internal/conjugation
go test -bench=. ./internal/conjugation/...
go vet ./...
```
