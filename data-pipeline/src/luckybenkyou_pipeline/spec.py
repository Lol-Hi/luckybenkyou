"""Load and expose shared contract definitions from spec/."""

from __future__ import annotations

import hashlib
import json
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml


@dataclass(frozen=True)
class LoadedSpec:
    """Loaded contract files and deterministic hash from spec/.

    Attributes:
        spec_version: Semantic version string declared in ``forms.yaml``.
        forms: Parsed contents of ``spec/forms.yaml``.
        supported_classes: Conjugation classes declared in ``conjugation/rules.yaml``.
        schemas: Loaded JSON Schema mappings keyed by ``grammar-template``,
            ``filled-grammar``, and ``vocab``.
        semantic_tags: Canonical set of valid semantic tag names.
        animacy_tags: Subset of ``semantic_tags`` belonging to the ``animacy`` axis.
        semantic_closures: Transitive ``implies`` closure (including the tag itself)
            for every semantic tag.
        collocation_args: Valid verb-argument collocation roles from
            ``grammar-template.schema.json``.
        spec_hash: Combined SHA-256 hex digest of all loaded spec files.
    """

    spec_version: str
    forms: dict[str, Any]
    supported_classes: frozenset[str]
    schemas: dict[str, dict[str, Any]]
    semantic_tags: frozenset[str]
    animacy_tags: frozenset[str]
    semantic_closures: dict[str, frozenset[str]]
    collocation_args: frozenset[str]
    spec_hash: str


def default_spec_dir() -> Path:
    """Resolve the repository's spec/ directory from CWD or package location.

    Returns:
        Absolute path to the ``spec/`` directory.
    """
    for candidate in (Path("spec"), Path("../spec")):
        if candidate.is_dir() and (candidate / "forms.yaml").is_file():
            return candidate.resolve()
    return (Path(__file__).resolve().parents[3] / "spec").resolve()


def _compute_semantic_closures(
    tags_cfg: dict[str, Any],
) -> tuple[frozenset[str], frozenset[str], dict[str, frozenset[str]]]:
    """Compute transitive implication closures and animacy tags from semantic-tags.yaml."""
    all_tags = frozenset(tags_cfg.keys())
    animacy_tags = frozenset(
        name for name, cfg in tags_cfg.items() if cfg.get("axis") == "animacy"
    )
    closures: dict[str, frozenset[str]] = {}
    for start in all_tags:
        visited: set[str] = {start}
        queue: deque[str] = deque([start])
        while queue:
            cur = queue.popleft()
            for implied in tags_cfg[cur].get("implies", ()):
                if implied not in visited:
                    visited.add(implied)
                    queue.append(implied)
        closures[start] = frozenset(visited)
    return all_tags, animacy_tags, closures


def load_spec(spec_dir: Path | None = None) -> LoadedSpec:
    """Load forms.yaml, semantic-tags.yaml, rules.yaml, and JSON schemas from spec_dir.

    Args:
        spec_dir: Optional path to the ``spec/`` directory. Defaults to
            :func:`default_spec_dir`.

    Returns:
        Parsed contract bundle with deterministic ``spec_hash``.
    """
    resolved = (spec_dir or default_spec_dir()).resolve()
    forms_path = resolved / "forms.yaml"
    semantic_tags_path = resolved / "semantic-tags.yaml"
    rules_path = resolved / "conjugation/rules.yaml"
    tmpl_schema_path = resolved / "schemas/grammar-template.schema.json"
    filled_schema_path = resolved / "schemas/filled-grammar.schema.json"
    vocab_schema_path = resolved / "schemas/vocab.schema.json"

    forms_raw = forms_path.read_bytes()
    semantic_raw = semantic_tags_path.read_bytes()
    rules_raw = rules_path.read_bytes()
    tmpl_schema_raw = tmpl_schema_path.read_bytes()
    filled_schema_raw = filled_schema_path.read_bytes()
    vocab_schema_raw = vocab_schema_path.read_bytes()

    forms_data: dict[str, Any] = yaml.safe_load(forms_raw.decode("utf-8"))
    semantic_data: dict[str, Any] = yaml.safe_load(semantic_raw.decode("utf-8"))
    rules_data: dict[str, Any] = yaml.safe_load(rules_raw.decode("utf-8"))
    schemas = {
        "grammar-template": json.loads(tmpl_schema_raw.decode("utf-8")),
        "filled-grammar": json.loads(filled_schema_raw.decode("utf-8")),
        "vocab": json.loads(vocab_schema_raw.decode("utf-8")),
    }
    semantic_tags, animacy_tags, semantic_closures = _compute_semantic_closures(
        semantic_data["tags"]
    )
    raw_args = (
        schemas["grammar-template"]
        .get("$defs", {})
        .get("CollocationArg", {})
        .get("enum")
    )
    if not isinstance(raw_args, list) or not raw_args:
        raise ValueError("grammar-template.schema.json missing non-empty $defs.CollocationArg.enum")
    collocation_args = frozenset(str(arg) for arg in raw_args)

    hasher = hashlib.sha256()
    for blob in (
        forms_raw,
        semantic_raw,
        rules_raw,
        tmpl_schema_raw,
        filled_schema_raw,
        vocab_schema_raw,
    ):
        hasher.update(blob)

    return LoadedSpec(
        spec_version=str(forms_data["spec_version"]),
        forms=forms_data,
        supported_classes=frozenset(rules_data["supported_classes"]),
        schemas=schemas,
        semantic_tags=semantic_tags,
        animacy_tags=animacy_tags,
        semantic_closures=semantic_closures,
        collocation_args=collocation_args,
        spec_hash=hasher.hexdigest(),
    )
