#!/usr/bin/env python3
"""Offline documentation validator for LuckyBenkyou."""

from __future__ import annotations

import argparse
import os
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

EXCLUDED_DIRS = {".git", "node_modules", ".venv", "dist", ".pytest_cache", ".ruff_cache"}
ALLOWED_MERMAID = ("flowchart", "sequenceDiagram", "classDiagram", "erDiagram", "stateDiagram-v2")

ROADMAP_READMES = [
    "README.md",
    "data-pipeline/README.md",
    "backend/README.md",
    "apps/web/README.md",
]

DEV_GUIDES = [
    "docs/dev-guide.md",
    "data-pipeline/dev-guide.md",
    "backend/dev-guide.md",
    "apps/web/dev-guide.md",
]

FEATURE_LOG_GUIDES = [
    ("data-pipeline/dev-guide.md", "DP-"),
    ("backend/dev-guide.md", "BE-"),
    ("apps/web/dev-guide.md", "FE-"),
]

GOVERNED_PROSE_DOCS = [
    "README.md",
    "docs/dev-guide.md",
    "docs/data-model.md",
    "data-pipeline/README.md",
    "data-pipeline/dev-guide.md",
    "backend/README.md",
    "backend/dev-guide.md",
    "apps/web/README.md",
    "apps/web/dev-guide.md",
    "supabase/README.md",
    "spec/README.md",
    "packages/api-client/README.md",
    "packages/quiz-core/README.md",
    "apps/mobile/README.md",
    ".agents/skills/writing-clearly-and-concisely/SKILL.md",
    ".agents/skills/mermaid-diagrams/SKILL.md",
    ".agents/skills/doc-gardening/SKILL.md",
    ".agents/skills/coding-standards/SKILL.md",
    ".agents/skills/coding-standards/references/go.md",
    ".agents/skills/coding-standards/references/python.md",
    ".agents/skills/coding-standards/references/typescript.md",
]

LINK_RE = re.compile(r"\[[^\]]+\]\(([^)]+)\)")
INLINE_CODE_RE = re.compile(r"`[^`]*`")
NA_RE = re.compile(r"(?i)Docs:\s*N/A\s*[—:-]\s*(?!<reason>)\S+")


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


def check_links(files: list[pathlib.Path]) -> list[str]:
    errors: list[str] = []
    for f in files:
        if "templates" in f.parts and ".agents" in f.parts:
            continue
        rel_f = f.relative_to(ROOT)
        lines = strip_frontmatter(f.read_text(encoding="utf-8")).splitlines()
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
                if f.name == "SKILL.md" and ("templates/" in raw or raw.startswith("../README.md")):
                    continue
                path_part, _, anchor = raw.partition("#")
                target = (f.parent / path_part).resolve() if path_part else f.resolve()
                if not target.exists() and rel_f == pathlib.Path(".github/PULL_REQUEST_TEMPLATE.md"):
                    target = (ROOT / path_part).resolve()
                if not target.exists():
                    errors.append(f"{rel_f}:{lineno}: broken link '{raw}' (missing file)")
                elif anchor and target.is_file() and target.suffix == ".md":
                    if anchor not in headings_in(target):
                        errors.append(f"{rel_f}:{lineno}: broken anchor '#{anchor}' in '{raw}'")
    return errors


def check_mermaid(files: list[pathlib.Path]) -> list[str]:
    errors: list[str] = []
    for f in files:
        rel_f = f.relative_to(ROOT)
        is_template = "templates" in f.parts and ".agents" in f.parts
        lines = strip_frontmatter(f.read_text(encoding="utf-8")).splitlines()
        idx = 0
        while idx < len(lines):
            if lines[idx].strip() == "```mermaid":
                start = idx + 1
                end = start
                while end < len(lines) and lines[end].strip() != "```":
                    end += 1
                if end >= len(lines):
                    errors.append(f"{rel_f}:{start}: unclosed mermaid fence")
                    break
                raw_block = "\n".join(lines[start:end])
                block = [l.strip() for l in lines[start:end] if l.strip()]
                if not block or not any(block[0].startswith(k) for k in ALLOWED_MERMAID):
                    hdr = block[0] if block else "<empty>"
                    errors.append(f"{rel_f}:{start}: disallowed mermaid type '{hdr}'")
                if "\\n" in raw_block:
                    errors.append(f"{rel_f}:{start}: literal \\n found in mermaid block")

                opens = sum(1 for l in block if re.match(r"^(subgraph|box|loop|alt|opt|par|critical)\b", l))
                closes = sum(1 for l in block if l == "end")
                if opens != closes:
                    errors.append(f"{rel_f}:{start}: unbalanced blocks (opens={opens}, end={closes})")

                if block and block[0].startswith("sequenceDiagram"):
                    acts = sum(1 for l in block if re.match(r"^activate\b", l) or re.search(r"->>?\+", l))
                    deacts = sum(1 for l in block if re.match(r"^deactivate\b", l) or re.search(r"--?>>?-|--?x-", l))
                    if acts == 0 or acts != deacts:
                        errors.append(
                            f"{rel_f}:{start}: sequence activation mismatch (activate={acts}, deactivate={deacts})"
                        )

                for m in re.finditer(r"\"`?(.*?)`?\"", raw_block, re.S):
                    label_lines = [x.strip() for x in m.group(1).splitlines()]
                    if len(label_lines) > 3:
                        errors.append(f"{rel_f}:{start}: node/edge label exceeds 3 lines: {label_lines}")
                    for ll in label_lines:
                        if len(ll) > 24:
                            errors.append(f"{rel_f}:{start}: label line >24 chars ({len(ll)}): '{ll}'")

                if block and (block[0].startswith("sequenceDiagram") or block[0].startswith("stateDiagram-v2")):
                    for l in block[1:]:
                        if l.startswith(("participant ", "box ", "end", "loop ", "alt ", "else", "Note ", "activate ", "deactivate ", "%%")):
                            if l.startswith("participant ") and " as " in l:
                                alias = l.split(" as ", 1)[1]
                                for seg in alias.split("<br/>"):
                                    if len(seg.strip()) > 24:
                                        errors.append(
                                            f"{rel_f}:{start}: participant line >24 chars ({len(seg.strip())}): '{seg.strip()}'"
                                        )
                            continue
                        if ":" in l:
                            msg = l.split(":", 1)[1].strip()
                            segs = msg.split("<br/>")
                            if len(segs) > 3:
                                errors.append(f"{rel_f}:{start}: message exceeds 3 lines: '{msg}'")
                            for seg in segs:
                                if len(seg.strip()) > 24:
                                    errors.append(
                                        f"{rel_f}:{start}: message line >24 chars ({len(seg.strip())}): '{seg.strip()}'"
                                    )

                cap_idx = end + 1
                if cap_idx >= len(lines) or not (
                    lines[cap_idx].strip().startswith("*") and lines[cap_idx].strip().endswith("*")
                ):
                    errors.append(f"{rel_f}:{end + 1}: missing italicized *caption* directly below diagram")
                else:
                    cap = lines[cap_idx].strip().strip("*")
                    cap_words = len([w for w in cap.split() if w])
                    if cap_words > 20:
                        errors.append(f"{rel_f}:{cap_idx + 1}: caption exceeds 20 words ({cap_words})")
                    if not is_template:
                        p_idx = cap_idx + 1
                        while p_idx < len(lines) and not lines[p_idx].strip():
                            p_idx += 1
                        if p_idx >= len(lines) or not lines[p_idx].strip().startswith("- "):
                            errors.append(f"{rel_f}:{cap_idx + 1}: expected bullet-point explanation below caption")
                idx = end + 1
            else:
                idx += 1
    return errors


def check_structure() -> list[str]:
    errors: list[str] = []
    for rel in ROADMAP_READMES:
        text = (ROOT / rel).read_text(encoding="utf-8")
        if "## Roadmap" not in text:
            errors.append(f"{rel}: missing '## Roadmap' section")

    for rel in DEV_GUIDES:
        lines = (ROOT / rel).read_text(encoding="utf-8").splitlines()
        if len(lines) > 400:
            errors.append(f"{rel}: {len(lines)} lines exceeds 400-line soft cap")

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


def check_prose() -> list[str]:
    errors: list[str] = []
    for rel in GOVERNED_PROSE_DOCS:
        text = strip_frontmatter((ROOT / rel).read_text(encoding="utf-8"))
        lines = text.splitlines()
        in_code = False
        paras: list[str] = []
        cur: list[str] = []
        for line in lines:
            s = line.strip()
            if s.startswith("```"):
                in_code = not in_code
                if cur:
                    paras.append(" ".join(cur))
                    cur = []
                continue
            if in_code or not s or s.startswith(("#", "|", ">", "<!--")):
                if cur:
                    paras.append(" ".join(cur))
                    cur = []
                continue
            if re.match(r"^([-*]|\d+\.)\s+", s):
                if cur:
                    paras.append(" ".join(cur))
                    cur = []
                paras.append(re.sub(r"^([-*]|\d+\.)\s+", "", s))
            else:
                cur.append(s)
        if cur:
            paras.append(" ".join(cur))

        for p in paras:
            sents = [x.strip() for x in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9`*\"\[])", p) if x.strip()]
            if len(sents) > 3:
                errors.append(f"{rel}: paragraph/bullet exceeds 3 sentences ({len(sents)}): {p[:60]}...")
            for sent in sents:
                words = [w for w in sent.split() if w]
                if len(words) > 20:
                    errors.append(f"{rel}: sentence exceeds 20 words ({len(words)}): {sent}")
    return errors


def check_pr_diff(base_ref: str, pr_body: str) -> list[str]:
    proc = subprocess.run(
        ["git", "diff", "--name-only", f"{base_ref}...HEAD"],
        cwd=ROOT,
        check=True,
        capture_output=True,
        text=True,
    )
    changed = [line.strip() for line in proc.stdout.splitlines() if line.strip()]
    if not changed:
        return []

    def is_doc(p: str) -> bool:
        return p.endswith(".md")

    affected: list[str] = []
    for p in changed:
        if is_doc(p):
            continue
        if p.startswith(("data-pipeline/", "supabase/")):
            if "data-pipeline/ or supabase/" not in affected:
                affected.append("data-pipeline/ or supabase/")
        elif p.startswith("backend/"):
            if "backend/" not in affected:
                affected.append("backend/")
        elif p.startswith(("apps/", "packages/")):
            if "apps/ or packages/" not in affected:
                affected.append("apps/ or packages/")
        elif p.startswith("spec/"):
            if "spec/" not in affected:
                affected.append("spec/")

    if not affected:
        return []

    doc_changes = [p for p in changed if is_doc(p)]
    missing: list[str] = []
    for comp in affected:
        if comp == "data-pipeline/ or supabase/":
            ok = any(p.startswith(("data-pipeline/", "supabase/", "docs/")) or p == "README.md" for p in doc_changes)
        elif comp == "backend/":
            ok = any(p.startswith(("backend/", "docs/")) or p == "README.md" for p in doc_changes)
        elif comp == "apps/ or packages/":
            ok = any(p.startswith(("apps/", "packages/", "docs/")) or p == "README.md" for p in doc_changes)
        elif comp == "spec/":
            ok = any(p.startswith(("spec/", "docs/", "data-pipeline/", "backend/", "apps/")) or p == "README.md" for p in doc_changes)
        else:
            ok = True
        if not ok:
            missing.append(comp)

    if missing and not NA_RE.search(pr_body):
        return [
            "Code changed without updating docs for: "
            + ", ".join(missing)
            + ". Update the affected README/dev-guide or include 'Docs: N/A — <reason>' in the PR description."
        ]
    return []


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate LuckyBenkyou documentation.")
    parser.add_argument("--base-ref", default="", help="Git base ref for PR docs-updated diff check")
    parser.add_argument("--pr-body-env", default="PR_BODY", help="Env var holding PR description body")
    args = parser.parse_args()

    md_files = iter_markdown_files()
    all_errors: list[str] = []

    link_errs = check_links(md_files)
    all_errors.extend(link_errs)
    if not link_errs:
        print(f"OK: internal links and anchors resolved across {len(md_files)} markdown files")

    mermaid_errs = check_mermaid(md_files)
    all_errors.extend(mermaid_errs)
    if not mermaid_errs:
        print("OK: all Mermaid diagrams pass syntax, wrapping, activation, and explanation checks")

    struct_errs = check_structure()
    all_errors.extend(struct_errs)
    if not struct_errs:
        print("OK: required README roadmaps, dev-guide feature logs, and 400-line caps passed")

    prose_errs = check_prose()
    all_errors.extend(prose_errs)
    if not prose_errs:
        print(f"OK: prose length limits (<=20 words/sentence, <=3 sentences/paragraph) passed on {len(GOVERNED_PROSE_DOCS)} docs")

    if args.base_ref:
        diff_errs = check_pr_diff(args.base_ref, os.environ.get(args.pr_body_env, ""))
        all_errors.extend(diff_errs)
        if not diff_errs:
            print(f"OK: PR docs-updated check passed against {args.base_ref}")

    if all_errors:
        for err in all_errors:
            print(f"ERROR: {err}", file=sys.stderr)
        return 1

    print("ALL DOC CHECKS PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
