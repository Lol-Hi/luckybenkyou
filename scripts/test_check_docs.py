"""Unit tests for PR diagram enforcement and Mermaid linting in scripts/check_docs.py."""

from __future__ import annotations

import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_docs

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
