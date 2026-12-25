"""Unit tests for abstraction guardrails, PR diagram enforcement and Mermaid linting in scripts/check_docs.py."""

from __future__ import annotations

import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_docs


class AbstractionGuardrailsTest(unittest.TestCase):
    """Verify high-level prose passes while UI trivia and identifier dumps fail."""

    def test_clean_prose_passes(self) -> None:
        text = (
            "## Web App\n\n"
            "- **Sketch UI Layer:** `web/src/components/sketch/` wraps "
            "`@luckybenkyou/sketch-kit` into reusable SVG controls.\n"
        )
        self.assertEqual(check_docs.find_abstraction_errors_in_text("docs/dev-guides/apps.md", text), [])

    def test_rejects_hex_colors_and_layout_units(self) -> None:
        text = "- Renders `32px` lines on `#fff9db` paper (`28dp` on mobile).\n"
        errors = check_docs.find_abstraction_errors_in_text("docs/dev-guides/apps.md", text)
        self.assertEqual(len(errors), 2)
        self.assertIn("#fff9db", errors[0])
        self.assertIn("32px", errors[1])
        self.assertIn("28dp", errors[1])

    def test_rejects_dense_parenthesized_component_dump(self) -> None:
        text = (
            "- **Controls:** Exposes (`SketchButton`, `SketchDropdown`, "
            "`SketchSlider`, `SketchCheckbox`, `SketchSwitch`, `SketchStamp`) widgets.\n"
        )
        errors = check_docs.find_abstraction_errors_in_text("apps/web/README.md", text)
        self.assertEqual(len(errors), 1)
        self.assertIn("6 symbols", errors[0])

    def test_allows_routes_and_cli_subcommand_lists(self) -> None:
        text = (
            "- Expo Router manages four screens (`/`, `/quiz`, `/summary`, `/settings`).\n"
            "- Pipeline stages (`fetch`, `build`, `validate`, `load`, `diff`, `promote`).\n"
        )
        self.assertEqual(check_docs.find_abstraction_errors_in_text("docs/dev-guides/apps.md", text), [])

    def test_ignores_key_files_tables_and_code_blocks(self) -> None:
        text = (
            "**Key files:** [`a.ts`](a.ts), (`b.ts`, `c.ts`, `d.ts`, `e.ts`)\n\n"
            "| Token | Value |\n|---|---|\n| Bg | `#fff9db` `32px` |\n\n"
            "```css\n.paper { background: #fff9db; height: 32px; }\n```\n"
        )
        self.assertEqual(check_docs.find_abstraction_errors_in_text("docs/dev-guides/apps.md", text), [])
        

VALID_FLOWCHART_BODY = """
## Summary
- Updates pipeline.

```mermaid
flowchart LR
    A["`vocab.py`"] --> B["`matching.py`"]
```
*Data flow from vocab normalization to shared POS matching.*

- **Matcher (`matching.py`):** Normalizes POS traits once.
"""


class CheckDocsPrDiagramTests(unittest.TestCase):
    def test_structural_changes_require_diagram_or_reason(self) -> None:
        for path in (
            "supabase/migrations/20261225_add.sql",
            "spec/schemas/filled-grammar.schema.json",
            "data-pipeline/src/luckybenkyou_pipeline/process/build.py",
            "backend/internal/content/snapshot.go",
            "backend/db/queries/content.sql",
            ".github/workflows/ci-docs.yml",
        ):
            errs = check_docs.find_pr_diagram_errors([path], "## Summary\n- No diagram here.\n")
            self.assertEqual(len(errs), 1, f"Expected diagram requirement error for {path}")
            self.assertIn("Diagram: N/A", errs[0])

    def test_test_only_and_docs_only_changes_do_not_require_diagram(self) -> None:
        errs = check_docs.find_pr_diagram_errors(
            [
                "backend/internal/content/loader_test.go",
                "data-pipeline/tests/unit/test_matching.py",
                "docs/data-model.md",
            ],
            "## Summary\n- Added tests and docs.\n",
        )
        self.assertEqual(errs, [])

    def test_valid_mermaid_diagram_passes(self) -> None:
        errs = check_docs.find_pr_diagram_errors(
            ["data-pipeline/src/luckybenkyou_pipeline/process/matching.py"],
            VALID_FLOWCHART_BODY,
        )
        self.assertEqual(errs, [])

    def test_diagram_na_rejects_placeholder_and_accepts_concrete_reason(self) -> None:
        placeholder = check_docs.find_pr_diagram_errors(
            ["backend/cmd/api/main.go"],
            "Diagram: N/A — <reason>",
        )
        self.assertEqual(len(placeholder), 1)

        concrete = check_docs.find_pr_diagram_errors(
            ["backend/cmd/api/main.go"],
            "Diagram: N/A — single-line log level tweak",
        )
        self.assertEqual(concrete, [])

    def test_invalid_mermaid_in_pr_body_is_caught(self) -> None:
        bad_body = """
```mermaid
flowchart LR
    A["very_long_flowchart_node_label_exceeding_limit"] --> B["ok"]
```
"""
        errs = check_docs.find_pr_diagram_errors(
            ["backend/internal/content/snapshot.go"],
            bad_body,
        )
        self.assertTrue(any(">15 chars" in e for e in errs), errs)
        self.assertTrue(any("missing italicized *caption*" in e for e in errs), errs)


if __name__ == "__main__":
    unittest.main()
