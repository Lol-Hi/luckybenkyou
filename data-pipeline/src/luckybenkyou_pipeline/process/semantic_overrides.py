"""Temporary deterministic semantic tag overrides and sense-splitting loader."""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, model_validator

from luckybenkyou_pipeline.spec import LoadedSpec

_SENSE_SLUG_RE = re.compile(r"^[a-z0-9_-]+$")


def _validate_non_empty_unique_tags(tags: list[str]) -> list[str]:
    if len(set(tags)) != len(tags):
        raise ValueError("tags must not contain duplicate entries")
    return tags


def _validate_sense_slug(value: str) -> str:
    if not _SENSE_SLUG_RE.match(value):
        raise ValueError(f"sense {value!r} must match ^[a-z0-9_-]+$")
    return value


def _validate_meanings(value: list[str]) -> list[str]:
    if any(not item.strip() for item in value):
        raise ValueError("meanings must contain only non-empty strings")
    return value


UniqueTags = Annotated[
    list[str],
    Field(min_length=1),
    AfterValidator(_validate_non_empty_unique_tags),
]
SenseSlug = Annotated[str, Field(min_length=1), AfterValidator(_validate_sense_slug)]
NonEmptyMeanings = Annotated[list[str], Field(min_length=1), AfterValidator(_validate_meanings)]


class _BaseOverride(BaseModel):
    """Shared keying fields for semantic override rules."""

    model_config = ConfigDict(extra="forbid")

    word: str = Field(min_length=1)
    reading: str = Field(min_length=1)
    jmdict_id: int | None = Field(default=None, ge=1)
    reason: str | None = None


class SetOverride(_BaseOverride):
    """Replace a noun's semantic tags with an explicit tag list."""

    op: Literal["set"]
    tags: UniqueTags


class AddOverride(_BaseOverride):
    """Union additional semantic tags onto WN-JA raw tags before closure."""

    op: Literal["add"]
    tags: UniqueTags


class RemoveOverride(_BaseOverride):
    """Strip noisy semantic tags and their dependents from WN-JA raw tags."""

    op: Literal["remove"]
    tags: UniqueTags


class SplitSense(BaseModel):
    """One sense branch produced when splitting a dual-animacy noun."""

    model_config = ConfigDict(extra="forbid")

    sense: SenseSlug
    tags: UniqueTags
    meanings: NonEmptyMeanings | None = None


class SplitOverride(_BaseOverride):
    """Expand one polysemous noun into multiple sense-scoped NounRecords."""

    op: Literal["split"]
    senses: list[SplitSense] = Field(min_length=2)

    @model_validator(mode="after")
    def _check_unique_senses(self) -> SplitOverride:
        names = [s.sense for s in self.senses]
        if len(set(names)) != len(names):
            raise ValueError("Duplicate sense names in split override")
        return self


SemanticOverride = Annotated[
    SetOverride | AddOverride | RemoveOverride | SplitOverride,
    Field(discriminator="op"),
]


class SemanticOverridesFile(BaseModel):
    """Top-level schema for ``data-pipeline/config/semantic_overrides.json``."""

    model_config = ConfigDict(extra="forbid")

    version: Literal[1]
    overrides: list[SemanticOverride]


@dataclass(frozen=True)
class LoadedSemanticOverrides:
    """Validated semantic overrides paired with their SHA-256 hash.

    Attributes:
        overrides: Validated override entries in declaration order.
        sha256: Lowercase SHA-256 hex digest of the source file or canonical JSON.
        path: Optional filesystem path from which overrides were loaded.
    """

    overrides: tuple[SemanticOverride, ...]
    sha256: str
    path: Path | None = None


def default_overrides_path() -> Path:
    """Resolve ``data-pipeline/config/semantic_overrides.json`` from CWD or package root."""
    for candidate in (
        Path("config/semantic_overrides.json"),
        Path("data-pipeline/config/semantic_overrides.json"),
    ):
        if candidate.is_file():
            return candidate.resolve()
    return (Path(__file__).resolve().parents[3] / "config/semantic_overrides.json").resolve()


def format_override_key(override: SemanticOverride) -> str:
    """Format an override key cleanly for diagnostics and warning messages."""
    if override.jmdict_id is not None:
        return f"{override.word} ({override.reading}, jmdict_id={override.jmdict_id})"
    return f"{override.word} ({override.reading})"


def _close_tags(tags: Sequence[str], spec: LoadedSpec, context: str) -> set[str]:
    unknown = set(tags) - spec.semantic_tags
    if unknown:
        raise ValueError(f"{context} references unknown semantic tag(s): {sorted(unknown)}")
    closed: set[str] = set()
    for tag in tags:
        closed.update(spec.semantic_closures[tag])
    return closed


def _validate_override_rules(
    overrides: Sequence[SemanticOverride],
    spec: LoadedSpec,
) -> None:
    """Enforce key uniqueness, non-overlapping scoping, and self-contained animacy rules."""
    seen_keys: set[tuple[str, str, int | None]] = set()
    broad_word_readings: set[tuple[str, str]] = set()
    scoped_word_readings: set[tuple[str, str]] = set()

    for ov in overrides:
        label = format_override_key(ov)
        key = (ov.word, ov.reading, ov.jmdict_id)
        if key in seen_keys:
            raise ValueError(f"Duplicate semantic override key: {label}")
        seen_keys.add(key)

        wr = (ov.word, ov.reading)
        if ov.jmdict_id is None:
            broad_word_readings.add(wr)
        else:
            scoped_word_readings.add(wr)

        # Reject mixing broad and jmdict_id-scoped rules on the same (word, reading)
        # so precedence between two rules targeting the same entry is never ambiguous.
        if wr in broad_word_readings and wr in scoped_word_readings:
            raise ValueError(
                f"Cannot mix broad and jmdict_id-scoped overrides for {ov.word} ({ov.reading})"
            )

        _validate_override_tags(ov, spec, label)


def _validate_override_tags(
    ov: SemanticOverride,
    spec: LoadedSpec,
    label: str,
) -> None:
    """Validate tag existence and load-time animacy constraints per operation."""
    if isinstance(ov, SetOverride):
        closed = _close_tags(ov.tags, spec, f"Override {label}")
        animacy = closed & spec.animacy_tags
        if len(animacy) != 1:
            raise ValueError(
                f"Override {label} (op='set') must close to exactly 1 animacy tag, "
                f"got {sorted(animacy)}"
            )
    elif isinstance(ov, AddOverride):
        closed = _close_tags(ov.tags, spec, f"Override {label}")
        animacy = closed & spec.animacy_tags
        if len(animacy) > 1:
            raise ValueError(
                f"Override {label} (op='add') must close to at most 1 animacy tag, "
                f"got {sorted(animacy)}"
            )
    elif isinstance(ov, RemoveOverride):
        _close_tags(ov.tags, spec, f"Override {label}")
    else:
        for sense in ov.senses:
            closed = _close_tags(sense.tags, spec, f"Override {label} sense {sense.sense!r}")
            animacy = closed & spec.animacy_tags
            if len(animacy) != 1:
                raise ValueError(
                    f"Override {label} sense {sense.sense!r} must close to exactly 1 "
                    f"animacy tag, got {sorted(animacy)}"
                )


def load_semantic_overrides(path: Path, spec: LoadedSpec) -> LoadedSemanticOverrides:
    """Load, validate, and hash a ``semantic_overrides.json`` file against ``spec``.

    Args:
        path: Path to the overrides JSON file.
        spec: Loaded contract bundle containing valid tags and implication closures.

    Returns:
        Validated :class:`LoadedSemanticOverrides` bundle.

    Raises:
        ValueError: If schema validation, key uniqueness, or load-time animacy rules fail.
    """
    raw_bytes = path.read_bytes()
    parsed = SemanticOverridesFile.model_validate_json(raw_bytes.decode("utf-8"))
    _validate_override_rules(parsed.overrides, spec)
    return LoadedSemanticOverrides(
        overrides=tuple(parsed.overrides),
        sha256=hashlib.sha256(raw_bytes).hexdigest(),
        path=path,
    )


def overrides_from_models(
    overrides: Sequence[SemanticOverride],
    spec: LoadedSpec,
) -> LoadedSemanticOverrides:
    """Validate an in-memory sequence of override models and compute a deterministic hash.

    Args:
        overrides: Override model instances to validate.
        spec: Loaded contract bundle containing valid tags and implication closures.

    Returns:
        Validated :class:`LoadedSemanticOverrides` bundle.
    """
    _validate_override_rules(overrides, spec)
    canonical = json.dumps(
        {"version": 1, "overrides": [ov.model_dump() for ov in overrides]},
        sort_keys=True,
        ensure_ascii=False,
    ).encode("utf-8")
    return LoadedSemanticOverrides(
        overrides=tuple(overrides),
        sha256=hashlib.sha256(canonical).hexdigest(),
        path=None,
    )
