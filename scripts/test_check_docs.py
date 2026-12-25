"""Unit tests for abstraction guardrails in scripts/check_docs.py."""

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


if __name__ == "__main__":
    unittest.main()
