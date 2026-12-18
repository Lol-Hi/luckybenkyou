# Python Docstrings (`data-pipeline/`)

Apply these rules alongside [`SKILL.md`](../SKILL.md) when editing handwritten Python under `data-pipeline/`.

## Format & Summary Line

- **PEP 257 and Google style:** Align all docstrings with Ruff `D` (`convention = "google"`).
- **Summary line (`D212`):** Start directly after `"""`, use imperative mood, and end with a period.
- **Module docstrings:** Start every non-empty `.py` file with a concise one-line module docstring.

## Sections & Typing

- **Sections:** Add `Args:`, `Returns:` (or `Yields:`), `Raises:`, and `Attributes:` on non-trivial public functions and classes.
- **Keep simple helpers brief:** Use a single-line docstring when the signature already explains inputs and outputs.
- **No type duplication:** Omit inline types inside `Args:` and `Returns:`. Let `pyright` enforce Python 3.11+ type annotations.

## Typer & Pydantic Caveats

- **Typer CLI commands:** Keep `@app.command` docstrings as short plain-text summaries for `--help`. Omit Google sections and RST double-backticks.
- **Typer options:** Document CLI flags with `typer.Option(..., help=...)` instead of function docstring `Args:` blocks.
- **Pydantic models:** Add concise class docstrings without altering `_slot_discriminator`, field validators, or `ConfigDict`.

## Tests & Tooling

- **Tests excluded:** Skip docstrings in `tests/**/*.py` unless a fixture or helper needs clarification.
- **Verify with tooling:** Run `uv run ruff check .` and `uv run pyright` after editing Python files.
