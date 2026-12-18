# Python Coding Standards (`data-pipeline/`)

Apply these idioms alongside [`SKILL.md`](../SKILL.md) when editing Python under `data-pipeline/`.

## Control Flow & Error Handling

- **Guard clauses first:** Validate preconditions early to keep transformation and loader logic flat.
- **Prefer EAFP:** Use `try`/`except SpecificError` where Pythonic instead of redundant pre-checks.
- **Never use bare `except:`:** Catch specific exception classes and preserve context when re-raising.

## Typing & Data Structures

- **Modern Python 3.11+ types:** Use `list[str]`, `dict[str, Any]`, `X | None`, and `Protocol`.
- **Zero unapproved `pyright` ignores:** Fix type mismatches directly instead of adding `# type: ignore`.
- **No mutable default arguments:** Use `None` or `field(default_factory=...)` instead of `[]` or `{}`.
- **Typed structured records:** Prefer Pydantic v2 models or `@dataclass(frozen=True)` over untyped nested dicts.

## Resources & Iteration

- **Context managers (`with`):** Always open files, `psycopg` connections, and DB transactions inside `with` blocks.
- **Generators for scale:** Stream large candidate or vocabulary sets with generators instead of materializing huge lists.

## Tooling Authority

- **Defer to `ruff` and `pyright`:** Let `ruff` own formatting, import sorting, and lint rules. Let `pyright` enforce static types.
