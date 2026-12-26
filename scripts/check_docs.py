#!/usr/bin/env python3
"""Offline documentation validator for LuckyBenkyou."""

from __future__ import annotations

import argparse
import functools
import itertools
import os
import pathlib
import re
import subprocess
import sys
from collections.abc import Iterator
from dataclasses import dataclass

ROOT = pathlib.Path(__file__).resolve().parent.parent

EXCLUDED_DIRS = {".git", "node_modules", ".venv", "dist", ".pytest_cache", ".ruff_cache"}
ALLOWED_MERMAID = ("flowchart", "sequenceDiagram", "classDiagram", "erDiagram", "stateDiagram-v2")

MAX_DIAGRAM_LABEL_LINES = 3
MAX_DIAGRAM_LINE_CHARS = 20
MAX_FLOWCHART_LINE_CHARS = 15
MAX_CAPTION_WORDS = 20
MAX_SENTENCES_PER_PARAGRAPH = 3
MAX_WORDS_PER_SENTENCE = 20
MAX_DEV_GUIDE_SENTENCES_PER_PARAGRAPH = 4
MAX_DEV_GUIDE_WORDS_PER_SENTENCE = 35

DEV_GUIDE_PROSE_DOCS = {
    "docs/dev-guide.md",
    "docs/data-model.md",
    "docs/dev-guides/data-pipeline.md",
    "docs/dev-guides/backend.md",
    "docs/dev-guides/apps.md",
}

ROADMAP_READMES = [
    "README.md",
    "data-pipeline/README.md",
    "backend/README.md",
    "apps/README.md",
]

FEATURE_LOG_GUIDES = [
    ("docs/dev-guides/data-pipeline.md", "DP-"),
    ("docs/dev-guides/backend.md", "BE-"),
    ("docs/dev-guides/apps.md", "FE-"),
]

GOVERNED_PROSE_DOCS = [
    "README.md",
    "docs/dev-guide.md",
    "docs/data-model.md",
    "data-pipeline/README.md",
    "docs/dev-guides/data-pipeline.md",
    "backend/README.md",
    "docs/dev-guides/backend.md",
    "apps/README.md",
    "docs/dev-guides/apps.md",
    "apps/web/README.md",
    "supabase/README.md",
    "spec/README.md",
    "packages/api-client/README.md",
    "packages/quiz-core/README.md",
    "packages/sketch-kit/README.md",
    "apps/mobile/README.md",
    ".agents/skills/writing-clearly-and-concisely/SKILL.md",
    ".agents/skills/mermaid-diagrams/SKILL.md",
    ".agents/skills/doc-fidelity/SKILL.md",
    ".agents/skills/doc-gardening/SKILL.md",
    ".agents/skills/coding-standards/SKILL.md",
    ".agents/skills/coding-standards/references/go.md",
    ".agents/skills/coding-standards/references/python.md",
    ".agents/skills/coding-standards/references/typescript.md",
    ".agents/skills/code-documentation/SKILL.md",
    ".agents/skills/code-documentation/references/go.md",
    ".agents/skills/code-documentation/references/python.md",
    ".agents/skills/code-documentation/references/typescript.md",
    ".agents/skills/ux-writing-and-heuristics/SKILL.md",
    ".agents/skills/ux-writing-and-heuristics/references/patterns.md",
]

ABSTRACTION_GUARD_DOCS = [
    "README.md",
    "docs/dev-guide.md",
    "docs/data-model.md",
    "data-pipeline/README.md",
    "docs/dev-guides/data-pipeline.md",
    "backend/README.md",
    "docs/dev-guides/backend.md",
    "apps/README.md",
    "docs/dev-guides/apps.md",
    "apps/web/README.md",
    "apps/mobile/README.md",
]

HEX_COLOR_RE = re.compile(r"#[0-9a-fA-F]{6}\b")
LAYOUT_UNIT_RE = re.compile(r"\b\d+(?:px|dp|rem)\b")
PAREN_GROUP_RE = re.compile(r"\(([^()]+)\)")
PASCAL_CODE_RE = re.compile(r"`[A-Z][A-Za-z0-9]+`")
MAX_PAREN_PASCAL_TOKENS = 5

COMPONENT_DOC_RULES: tuple[tuple[str, tuple[str, ...], tuple[str, ...]], ...] = (
    (
        "data-pipeline/ or supabase/",
        ("data-pipeline/", "supabase/"),
        ("data-pipeline/", "supabase/", "docs/"),
    ),
    (
        "backend/",
        ("backend/",),
        ("backend/", "docs/"),
    ),
    (
        "apps/ or packages/",
        ("apps/", "packages/"),
        ("apps/", "packages/", "docs/"),
    ),
    (
        "spec/",
        ("spec/",),
        ("spec/", "docs/", "data-pipeline/", "backend/", "apps/"),
    ),
)

_SEQ_CONTROL_PREFIXES = (
    "participant ",
    "box ",
    "end",
    "loop ",
    "alt ",
    "else",
    "activate ",
    "deactivate ",
    "%%",
)

LINK_RE = re.compile(r"\[[^\]]+\]\(([^)]+)\)")
INLINE_CODE_RE = re.compile(r"`[^`]*`")
NA_RE = re.compile(r"(?i)Docs:\s*N/A\s*[—:-]\s*(?!<reason>)\S+")
DIAGRAM_NA_RE = re.compile(r"(?i)Diagram:\s*N/A\s*[—:-]\s*(?!<reason>)\S+")

DIAGRAM_REQUIRED_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("database migrations", ("supabase/migrations/",)),
    ("shared schemas / OpenAPI", ("spec/schemas/", "spec/openapi/")),
    ("data-pipeline logic", ("data-pipeline/src/",)),
    ("backend runtime / queries", ("backend/cmd/", "backend/internal/", "backend/db/")),
    ("CI/CD workflows", (".github/workflows/",)),
)


@dataclass(frozen=True)
class _MermaidBlock:
    start_line: int
    end_idx: int
    raw: str
    lines: tuple[str, ...]
    unclosed: bool = False


def iter_markdown_files() -> list[pathlib.Path]:
    result: list[pathlib.Path] = []
    for path in sorted(ROOT.rglob("*.md")):
        if any(part in EXCLUDED_DIRS for part in path.parts):
            continue
        result.append(path)
    return result


def strip_frontmatter(text: str) -> str:
    if text.startswith("---\n") and "\n---\n" in text[4:]:
        return text.split("\n---\n", 1)[1]
    return text


def github_slug(heading: str) -> str:
    s = heading.strip().lower()
    s = re.sub(r"`([^`]*)`", r"\1", s)
    s = re.sub(r"[^\w\s-]", "", s)
    s = re.sub(r"\s", "-", s.strip())
    return s


@functools.cache
def headings_in(path: pathlib.Path) -> set[str]:
    slugs: set[str] = set()
    counts: dict[str, int] = {}
    in_code = False
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip().startswith("```"):
            in_code = not in_code
            continue
        if in_code:
            continue
        m = re.match(r"^#{1,6}\s+(.+)$", line)
        if m:
            base = github_slug(m.group(1))
            counts[base] = counts.get(base, -1) + 1
            slugs.add(base if counts[base] == 0 else f"{base}-{counts[base]}")
    return slugs


def _find_file_link_errors(path: pathlib.Path) -> list[str]:
    errors: list[str] = []
    rel_f = path.relative_to(ROOT)
    lines = strip_frontmatter(path.read_text(encoding="utf-8")).splitlines()
    in_code = False
    for lineno, line in enumerate(lines, 1):
        if line.strip().startswith("```"):
            in_code = not in_code
            continue
        if in_code:
            continue
        cleaned = INLINE_CODE_RE.sub("", line)
        for m in LINK_RE.finditer(cleaned):
            raw = m.group(1).strip()
            if raw.startswith(("http://", "https://", "mailto:")):
                continue
            if path.name == "SKILL.md" and ("templates/" in raw or raw.startswith("../README.md")):
                continue
            path_part, _, anchor = raw.partition("#")
            target = (path.parent / path_part).resolve() if path_part else path.resolve()
            if not target.exists() and rel_f == pathlib.Path(".github/PULL_REQUEST_TEMPLATE.md"):
                target = (ROOT / path_part).resolve()
            if not target.exists():
                errors.append(f"{rel_f}:{lineno}: broken link '{raw}' (missing file)")
            elif (
                anchor
                and target.is_file()
                and target.suffix == ".md"
                and anchor not in headings_in(target)
            ):
                errors.append(f"{rel_f}:{lineno}: broken anchor '#{anchor}' in '{raw}'")
    return errors


def find_link_errors(files: list[pathlib.Path]) -> list[str]:
    errors: list[str] = []
    for path in files:
        if "templates" in path.parts and ".agents" in path.parts:
            continue
        errors.extend(_find_file_link_errors(path))
    return errors


def _strip_mermaid_frontmatter(raw_lines: list[str]) -> list[str]:
    if not raw_lines or raw_lines[0].strip() != "---":
        return raw_lines
    for idx in range(1, len(raw_lines)):
        if raw_lines[idx].strip() == "---":
            return raw_lines[idx + 1 :]
    return raw_lines


def _iter_mermaid_blocks(lines: list[str]) -> Iterator[_MermaidBlock]:
    idx = 0
    while idx < len(lines):
        if lines[idx].strip() != "```mermaid":
            idx += 1
            continue
        start = idx + 1
        end = start
        while end < len(lines) and lines[end].strip() != "```":
            end += 1
        if end >= len(lines):
            yield _MermaidBlock(start_line=start, end_idx=end, raw="", lines=(), unclosed=True)
            return
        body_lines = _strip_mermaid_frontmatter(lines[start:end])
        raw_block = "\n".join(body_lines)
        stripped_lines = tuple(line.strip() for line in body_lines if line.strip())
        yield _MermaidBlock(start_line=start, end_idx=end, raw=raw_block, lines=stripped_lines)
        idx = end + 1


def _find_mermaid_syntax_errors(rel_f: pathlib.Path, block: _MermaidBlock) -> list[str]:
    errors: list[str] = []
    start = block.start_line
    if not block.lines or not any(block.lines[0].startswith(k) for k in ALLOWED_MERMAID):
        hdr = block.lines[0] if block.lines else "<empty>"
        errors.append(f"{rel_f}:{start}: disallowed mermaid type '{hdr}'")
    if "\\n" in block.raw:
        errors.append(f"{rel_f}:{start}: literal \\n found in mermaid block")
    if any(re.match(r"^note\b", line, re.IGNORECASE) for line in block.lines):
        errors.append(
            f"{rel_f}:{start}: Mermaid note blocks are forbidden; move notes into surrounding prose"
        )

    opens = sum(
        1
        for line in block.lines
        if re.match(r"^(subgraph|box|loop|alt|opt|par|critical)\b", line)
    )
    closes = sum(1 for line in block.lines if line == "end")
    if opens != closes:
        errors.append(f"{rel_f}:{start}: unbalanced blocks (opens={opens}, end={closes})")

    if block.lines and block.lines[0].startswith("sequenceDiagram"):
        acts = sum(
            1
            for line in block.lines
            if re.match(r"^activate\b", line) or re.search(r"->>?\+", line)
        )
        deacts = sum(
            1
            for line in block.lines
            if re.match(r"^deactivate\b", line) or re.search(r"--?>>?-|--?x-", line)
        )
        if acts == 0 or acts != deacts:
            errors.append(
                f"{rel_f}:{start}: sequence activation mismatch "
                f"(activate={acts}, deactivate={deacts})"
            )
    return errors


def _find_mermaid_label_errors(rel_f: pathlib.Path, block: _MermaidBlock) -> list[str]:
    errors: list[str] = []
    start = block.start_line
    is_box_diagram = bool(
        block.lines and block.lines[0].startswith(("flowchart", "stateDiagram-v2"))
    )
    max_chars = MAX_FLOWCHART_LINE_CHARS if is_box_diagram else MAX_DIAGRAM_LINE_CHARS

    for m in re.finditer(r"\"`?(.*?)`?\"", block.raw, re.DOTALL):
        label_lines = [
            seg.strip()
            for line in m.group(1).splitlines()
            for seg in re.split(r"<br\s*/?>", line)
        ]
        if len(label_lines) > MAX_DIAGRAM_LABEL_LINES:
            errors.append(
                f"{rel_f}:{start}: node/edge label exceeds "
                f"{MAX_DIAGRAM_LABEL_LINES} lines: {label_lines}"
            )
        for label_line in label_lines:
            if len(label_line) > max_chars:
                errors.append(
                    f"{rel_f}:{start}: label line >{max_chars} chars "
                    f"({len(label_line)}): '{label_line}'"
                )
    return errors


def _find_br_line_length_errors(
    rel_f: pathlib.Path, start_line: int, kind: str, text: str
) -> list[str]:
    errors: list[str] = []
    for seg in text.split("<br/>"):
        stripped = seg.strip()
        if len(stripped) > MAX_DIAGRAM_LINE_CHARS:
            errors.append(
                f"{rel_f}:{start_line}: {kind} line >{MAX_DIAGRAM_LINE_CHARS} chars "
                f"({len(stripped)}): '{stripped}'"
            )
    return errors


def _find_mermaid_sequence_errors(rel_f: pathlib.Path, block: _MermaidBlock) -> list[str]:
    if not block.lines or not block.lines[0].startswith(("sequenceDiagram", "stateDiagram-v2")):
        return []
    errors: list[str] = []
    start = block.start_line
    for line in block.lines[1:]:
        if line.startswith(_SEQ_CONTROL_PREFIXES):
            if line.startswith("participant ") and " as " in line:
                alias = line.split(" as ", 1)[1]
                errors.extend(_find_br_line_length_errors(rel_f, start, "participant", alias))
            continue
        if ":" not in line:
            continue
        msg = line.split(":", 1)[1].strip()
        segs = msg.split("<br/>")
        if len(segs) > MAX_DIAGRAM_LABEL_LINES:
            errors.append(
                f"{rel_f}:{start}: message exceeds {MAX_DIAGRAM_LABEL_LINES} lines: '{msg}'"
            )
        errors.extend(_find_br_line_length_errors(rel_f, start, "message", msg))
    return errors


def _find_mermaid_caption_errors(
    rel_f: pathlib.Path, lines: list[str], end_idx: int
) -> tuple[list[str], int | None]:
    cap_idx = end_idx + 1
    if cap_idx >= len(lines) or not (
        lines[cap_idx].strip().startswith("*") and lines[cap_idx].strip().endswith("*")
    ):
        return [
            f"{rel_f}:{end_idx + 1}: missing italicized *caption* directly below diagram"
        ], None

    errors: list[str] = []
    cap = lines[cap_idx].strip().strip("*")
    cap_words = len([w for w in cap.split() if w])
    if cap_words > MAX_CAPTION_WORDS:
        errors.append(
            f"{rel_f}:{cap_idx + 1}: caption exceeds {MAX_CAPTION_WORDS} words ({cap_words})"
        )
    return errors, cap_idx


def _find_mermaid_explanation_errors(
    rel_f: pathlib.Path, lines: list[str], cap_idx: int
) -> list[str]:
    p_idx = cap_idx + 1
    while p_idx < len(lines) and not lines[p_idx].strip():
        p_idx += 1
    if p_idx >= len(lines):
        return [f"{rel_f}:{cap_idx + 1}: expected explanation below diagram caption"]
    first = lines[p_idx].strip()
    if first.startswith(("#", "```", "|")):
        return [f"{rel_f}:{cap_idx + 1}: expected explanation below diagram caption"]
    return []


def find_mermaid_errors_in_lines(
    rel_f: pathlib.Path, lines: list[str], *, is_template: bool = False
) -> list[str]:
    errors: list[str] = []
    for block in _iter_mermaid_blocks(lines):
        if block.unclosed:
            errors.append(f"{rel_f}:{block.start_line}: unclosed mermaid fence")
            continue
        errors.extend(_find_mermaid_syntax_errors(rel_f, block))
        errors.extend(_find_mermaid_label_errors(rel_f, block))
        errors.extend(_find_mermaid_sequence_errors(rel_f, block))
        cap_errs, cap_idx = _find_mermaid_caption_errors(rel_f, lines, block.end_idx)
        errors.extend(cap_errs)
        if cap_idx is not None and not is_template:
            errors.extend(_find_mermaid_explanation_errors(rel_f, lines, cap_idx))
    return errors


def find_mermaid_errors(files: list[pathlib.Path]) -> list[str]:
    errors: list[str] = []
    for path in files:
        rel_f = path.relative_to(ROOT)
        is_template = "templates" in path.parts and ".agents" in path.parts
        lines = strip_frontmatter(path.read_text(encoding="utf-8")).splitlines()
        errors.extend(find_mermaid_errors_in_lines(rel_f, lines, is_template=is_template))
    return errors


def find_structure_errors() -> list[str]:
    errors: list[str] = []
    for rel in ROADMAP_READMES:
        text = (ROOT / rel).read_text(encoding="utf-8")
        if "## Roadmap" not in text:
            errors.append(f"{rel}: missing '## Roadmap' section")

    for rel, prefix in FEATURE_LOG_GUIDES:
        text = (ROOT / rel).read_text(encoding="utf-8")
        if "## Implemented Features" not in text:
            errors.append(f"{rel}: missing '## Implemented Features' section")
        if "| ID | Feature | Key files / entry points | Added in |" not in text:
            errors.append(f"{rel}: missing standard Implemented Features table header")
        ids = re.findall(rf"\|\s*`({prefix}\d+)`\s*\|", text)
        if not ids:
            errors.append(f"{rel}: no '{prefix}XX' entries found in Implemented Features")
        elif len(ids) != len(set(ids)):
            errors.append(f"{rel}: duplicate feature IDs found: {ids}")
    return errors


def _iter_prose_paragraphs(text: str) -> Iterator[str]:
    in_code = False
    cur: list[str] = []
    for line in itertools.chain(text.splitlines(), [""]):
        stripped = line.strip()
        if stripped.startswith("```"):
            in_code = not in_code
            break_para = True
        elif in_code or not stripped or stripped.startswith(("#", "|", ">", "<!--")):
            break_para = True
        else:
            break_para = False

        list_match = None if break_para else re.match(r"^([-*]|\d+\.)\s+", stripped)
        if break_para or list_match:
            if cur:
                yield " ".join(cur)
                cur.clear()
            if list_match:
                yield stripped[list_match.end() :]
            continue
        cur.append(stripped)


def find_prose_errors() -> list[str]:
    errors: list[str] = []
    for rel in GOVERNED_PROSE_DOCS:
        is_dev_guide = rel in DEV_GUIDE_PROSE_DOCS
        max_words = MAX_DEV_GUIDE_WORDS_PER_SENTENCE if is_dev_guide else MAX_WORDS_PER_SENTENCE
        max_sents = (
            MAX_DEV_GUIDE_SENTENCES_PER_PARAGRAPH if is_dev_guide else MAX_SENTENCES_PER_PARAGRAPH
        )
        text = strip_frontmatter((ROOT / rel).read_text(encoding="utf-8"))
        for para in _iter_prose_paragraphs(text):
            sents = [
                x.strip()
                for x in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9`*\"\[])", para)
                if x.strip()
            ]
            if len(sents) > max_sents:
                errors.append(
                    f"{rel}: paragraph/bullet exceeds {max_sents} "
                    f"sentences ({len(sents)}): {para[:60]}..."
                )
            for sent in sents:
                words = [w for w in sent.split() if w]
                if len(words) > max_words:
                    errors.append(
                        f"{rel}: sentence exceeds {max_words} words "
                        f"({len(words)}): {sent}"
                    )
    return errors


def find_abstraction_errors_in_text(rel: str, text: str) -> list[str]:
    """Check architectural prose for raw hex colors, layout units, and dense identifier lists."""
    errors: list[str] = []
    for para in _iter_prose_paragraphs(strip_frontmatter(text)):
        if para.startswith("**Key files:**"):
            continue
        hex_hits = HEX_COLOR_RE.findall(para)
        if hex_hits:
            errors.append(
                f"{rel}: avoid raw hex color literal(s) {hex_hits} in architectural prose: {para[:80]}"
            )
        unit_hits = LAYOUT_UNIT_RE.findall(para)
        if unit_hits:
            errors.append(
                f"{rel}: avoid raw layout unit(s) {unit_hits} in architectural prose: {para[:80]}"
            )
        for m in PAREN_GROUP_RE.finditer(para):
            tokens = PASCAL_CODE_RE.findall(m.group(1))
            if len(tokens) > MAX_PAREN_PASCAL_TOKENS:
                errors.append(
                    f"{rel}: avoid parenthesized component/type dump ({len(tokens)} symbols) "
                    f"in prose: ({m.group(1)[:80]})"
                )
    return errors


def find_abstraction_errors() -> list[str]:
    """Run abstraction-level checks across governed architectural docs and app READMEs."""
    errors: list[str] = []
    for rel in ABSTRACTION_GUARD_DOCS:
        text = (ROOT / rel).read_text(encoding="utf-8")
        errors.extend(find_abstraction_errors_in_text(rel, text))
    return errors

def _changed_files_since(base_ref: str) -> list[str]:
    proc = subprocess.run(
        ["git", "diff", "--name-only", f"{base_ref}...HEAD"],
        cwd=ROOT,
        check=True,
        capture_output=True,
        text=True,
    )
    return [line.strip() for line in proc.stdout.splitlines() if line.strip()]


def _is_non_test_structural_file(path: str) -> bool:
    if path.endswith(".md") or path.endswith("_test.go"):
        return False
    return True


def find_pr_diagram_errors(changed: list[str], pr_body: str) -> list[str]:
    if not changed:
        return []

    structural = [p for p in changed if _is_non_test_structural_file(p)]
    triggered = [
        label
        for label, prefixes in DIAGRAM_REQUIRED_RULES
        if any(p.startswith(prefixes) for p in structural)
    ]

    body_lines = pr_body.splitlines()
    blocks = list(_iter_mermaid_blocks(body_lines))
    errors: list[str] = []

    if triggered and not blocks and not DIAGRAM_NA_RE.search(pr_body):
        errors.append(
            "Structural changes require a Mermaid diagram in the PR description for: "
            + ", ".join(triggered)
            + ". Add an Architecture / Flow Mermaid diagram with caption & walkthrough, "
            "or include 'Diagram: N/A — <reason>' for genuinely trivial edits."
        )

    if blocks:
        errors.extend(find_mermaid_errors_in_lines(pathlib.Path("PR_BODY"), body_lines))

    return errors


def find_pr_diff_errors(base_ref: str, pr_body: str) -> list[str]:
    changed = _changed_files_since(base_ref)
    if not changed:
        return []

    code_changes = [p for p in changed if not p.endswith(".md")]
    doc_changes = [p for p in changed if p.endswith(".md")]
    missing = [
        label
        for label, code_prefixes, doc_prefixes in COMPONENT_DOC_RULES
        if any(p.startswith(code_prefixes) for p in code_changes)
        and not any(p == "README.md" or p.startswith(doc_prefixes) for p in doc_changes)
    ]

    if missing and not NA_RE.search(pr_body):
        return [
            "Code changed without updating docs for: "
            + ", ".join(missing)
            + ". Update the affected README/dev-guide or include "
            "'Docs: N/A — <reason>' in the PR description."
        ]
    return []


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate LuckyBenkyou documentation.")
    parser.add_argument("--base-ref", default="", help="Git base ref for PR docs-updated diff check")
    parser.add_argument("--pr-body-env", default="PR_BODY", help="Env var holding PR description body")
    args = parser.parse_args()

    md_files = iter_markdown_files()
    all_errors: list[str] = []

    link_errs = find_link_errors(md_files)
    all_errors.extend(link_errs)
    if not link_errs:
        print(f"OK: internal links and anchors resolved across {len(md_files)} markdown files")

    mermaid_errs = find_mermaid_errors(md_files)
    all_errors.extend(mermaid_errs)
    if not mermaid_errs:
        print("OK: all Mermaid diagrams pass syntax, wrapping, activation, and explanation checks")

    struct_errs = find_structure_errors()
    all_errors.extend(struct_errs)
    if not struct_errs:
        print(
            "OK: required README roadmaps and dev-guide feature logs passed"
        )

    prose_errs = find_prose_errors()
    all_errors.extend(prose_errs)
    if not prose_errs:
        print(
            f"OK: prose length limits (<={MAX_WORDS_PER_SENTENCE}w/{MAX_SENTENCES_PER_PARAGRAPH}s "
            f"scannable, <={MAX_DEV_GUIDE_WORDS_PER_SENTENCE}w/"
            f"{MAX_DEV_GUIDE_SENTENCES_PER_PARAGRAPH}s dev-guides) passed on "
            f"{len(GOVERNED_PROSE_DOCS)} docs"
        )

    abstraction_errs = find_abstraction_errors()
    all_errors.extend(abstraction_errs)
    if not abstraction_errs:
        print(
            "OK: abstraction guardrails (no hex colors, layout units, or identifier dumps) "
            f"passed on {len(ABSTRACTION_GUARD_DOCS)} docs"
        )

    if args.base_ref:
        pr_body = os.environ.get(args.pr_body_env, "")
        changed = _changed_files_since(args.base_ref)
        diff_errs = find_pr_diff_errors(args.base_ref, pr_body)
        all_errors.extend(diff_errs)
        if not diff_errs:
            print(f"OK: PR docs-updated check passed against {args.base_ref}")

        diag_errs = find_pr_diagram_errors(changed, pr_body)
        all_errors.extend(diag_errs)
        if not diag_errs:
            print(f"OK: PR diagram check passed against {args.base_ref}")

    if all_errors:
        for err in all_errors:
            print(f"ERROR: {err}", file=sys.stderr)
        return 1

    print("ALL DOC CHECKS PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
