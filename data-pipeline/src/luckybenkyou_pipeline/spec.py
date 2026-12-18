"""Load and expose shared contract definitions from spec/."""

from __future__ import annotations

import hashlib
import json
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
        schemas: Loaded JSON Schema mappings keyed by ``grammar-template`` and
            ``filled-grammar``.
        spec_hash: Combined SHA-256 hex digest of all loaded spec files.
    """

    spec_version: str
    forms: dict[str, Any]
    supported_classes: frozenset[str]
    schemas: dict[str, dict[str, Any]]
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


def load_spec(spec_dir: Path | None = None) -> LoadedSpec:
    """Load forms.yaml, conjugation/rules.yaml, and JSON schemas from spec_dir.

    Args:
        spec_dir: Optional path to the ``spec/`` directory. Defaults to
            :func:`default_spec_dir`.

    Returns:
        Parsed contract bundle with deterministic ``spec_hash``.
    """
    resolved = (spec_dir or default_spec_dir()).resolve()
    forms_path = resolved / "forms.yaml"
    rules_path = resolved / "conjugation/rules.yaml"
    tmpl_schema_path = resolved / "schemas/grammar-template.schema.json"
    filled_schema_path = resolved / "schemas/filled-grammar.schema.json"

    forms_raw = forms_path.read_bytes()
    rules_raw = rules_path.read_bytes()
    tmpl_schema_raw = tmpl_schema_path.read_bytes()
    filled_schema_raw = filled_schema_path.read_bytes()

    forms_data: dict[str, Any] = yaml.safe_load(forms_raw.decode("utf-8"))
    rules_data: dict[str, Any] = yaml.safe_load(rules_raw.decode("utf-8"))
    schemas = {
        "grammar-template": json.loads(tmpl_schema_raw.decode("utf-8")),
        "filled-grammar": json.loads(filled_schema_raw.decode("utf-8")),
    }

    hasher = hashlib.sha256()
    for blob in (forms_raw, rules_raw, tmpl_schema_raw, filled_schema_raw):
        hasher.update(blob)

    return LoadedSpec(
        spec_version=str(forms_data["spec_version"]),
        forms=forms_data,
        supported_classes=frozenset(rules_data["supported_classes"]),
        schemas=schemas,
        spec_hash=hasher.hexdigest(),
    )
