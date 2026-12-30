"""Temporary deterministic semantic tag overrides and sense-splitting commands."""

from __future__ import annotations

import hashlib
import json
import re
from abc import ABC, abstractmethod
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, model_validator

from luckybenkyou_pipeline.models.vocab import NounRecord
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


def _close_tags(tags: Iterable[str], spec: LoadedSpec, context: str) -> set[str]:
    tag_set = set(tags)
    unknown = tag_set - spec.semantic_tags
    if unknown:
        raise ValueError(f"{context} references unknown semantic tag(s): {sorted(unknown)}")
    closed: set[str] = set()
    for tag in tag_set:
        closed.update(spec.semantic_closures[tag])
    return closed


def _apply_single_tag_set(
    record: NounRecord,
    label: str,
    op: str,
    candidate_tags: frozenset[str],
    spec: LoadedSpec,
) -> list[NounRecord]:
    closed = _close_tags(candidate_tags, spec, f"Override {label}")
    animacy = closed & spec.animacy_tags
    if len(animacy) != 1:
        raise ValueError(
            f"Override {label} (op={op!r}) must resolve to exactly 1 animacy tag, "
            f"got {sorted(animacy)}"
        )
    return [record.model_copy(update={"semantic_tags": sorted(closed)})]


UniqueTags = Annotated[
    list[str],
    Field(min_length=1),
    AfterValidator(_validate_non_empty_unique_tags),
]
SenseSlug = Annotated[str, Field(min_length=1), AfterValidator(_validate_sense_slug)]
NonEmptyMeanings = Annotated[list[str], Field(min_length=1), AfterValidator(_validate_meanings)]


class _BaseOverride(BaseModel, ABC):
    """Abstract command base for semantic override rules."""

    model_config = ConfigDict(extra="forbid")

    word: str = Field(min_length=1)
    reading: str = Field(min_length=1)
    jmdict_id: int | None = Field(default=None, ge=1)
    reason: str | None = None

    def key_label(self) -> str:
        """Format this override's key for diagnostics and warning messages."""
        if self.jmdict_id is not None:
            return f"{self.word} ({self.reading}, jmdict_id={self.jmdict_id})"
        return f"{self.word} ({self.reading})"

    @property
    def is_split(self) -> bool:
        """Return whether this command expands one noun into multiple senses."""
        return False

    @abstractmethod
    def validate_against_spec(self, spec: LoadedSpec) -> None:
        """Validate tag names and load-time animacy invariants against ``spec``."""

    @abstractmethod
    def apply(
        self,
        record: NounRecord,
        raw_tags: frozenset[str],
        spec: LoadedSpec,
    ) -> list[NounRecord]:
        """Apply this override command to ``record`` and enforce single animacy."""


class SetOverride(_BaseOverride):
    """Command that replaces a noun's semantic tags with an explicit tag list."""

    op: Literal["set"]
    tags: UniqueTags

    def validate_against_spec(self, spec: LoadedSpec) -> None:
        """Verify all tags exist and close to exactly one animacy tag."""
        label = self.key_label()
        closed = _close_tags(self.tags, spec, f"Override {label}")
        animacy = closed & spec.animacy_tags
        if len(animacy) != 1:
            raise ValueError(
                f"Override {label} (op='set') must close to exactly 1 animacy tag, "
                f"got {sorted(animacy)}"
            )

    def apply(
        self,
        record: NounRecord,
        raw_tags: frozenset[str],
        spec: LoadedSpec,
    ) -> list[NounRecord]:
        """Replace ``record`` tags with ``self.tags`` and enforce single animacy."""
        _ = raw_tags
        return _apply_single_tag_set(
            record,
            f"{record.id!r} ({self.key_label()})",
            self.op,
            frozenset(self.tags),
            spec,
        )


class AddOverride(_BaseOverride):
    """Command that unions additional semantic tags onto WN-JA raw tags before closure."""

    op: Literal["add"]
    tags: UniqueTags

    def validate_against_spec(self, spec: LoadedSpec) -> None:
        """Verify all tags exist and close to at most one animacy tag."""
        label = self.key_label()
        closed = _close_tags(self.tags, spec, f"Override {label}")
        animacy = closed & spec.animacy_tags
        if len(animacy) > 1:
            raise ValueError(
                f"Override {label} (op='add') must close to at most 1 animacy tag, "
                f"got {sorted(animacy)}"
            )

    def apply(
        self,
        record: NounRecord,
        raw_tags: frozenset[str],
        spec: LoadedSpec,
    ) -> list[NounRecord]:
        """Union ``self.tags`` onto ``raw_tags`` and enforce single animacy."""
        return _apply_single_tag_set(
            record,
            f"{record.id!r} ({self.key_label()})",
            self.op,
            raw_tags | frozenset(self.tags),
            spec,
        )


class RemoveOverride(_BaseOverride):
    """Command that strips noisy semantic tags and their dependents from WN-JA raw tags."""

    op: Literal["remove"]
    tags: UniqueTags

    def validate_against_spec(self, spec: LoadedSpec) -> None:
        """Verify all tags to remove exist in ``spec.semantic_tags``."""
        _close_tags(self.tags, spec, f"Override {self.key_label()}")

    def apply(
        self,
        record: NounRecord,
        raw_tags: frozenset[str],
        spec: LoadedSpec,
    ) -> list[NounRecord]:
        """Strip listed tags and any child tags whose closure implies them."""
        remove_set = frozenset(self.tags)
        # Drop any raw tag whose closure intersects remove_set so removing a parent
        # like 'animate' also removes 'person' before re-computing closure.
        remaining = frozenset(
            t for t in raw_tags if not (spec.semantic_closures[t] & remove_set)
        )
        return _apply_single_tag_set(
            record,
            f"{record.id!r} ({self.key_label()})",
            self.op,
            remaining,
            spec,
        )


class SplitSense(BaseModel):
    """One sense branch produced when splitting a dual-animacy noun."""

    model_config = ConfigDict(extra="forbid")

    sense: SenseSlug
    tags: UniqueTags
    meanings: NonEmptyMeanings | None = None


class SplitOverride(_BaseOverride):
    """Command that expands one polysemous noun into sense-scoped NounRecords."""

    op: Literal["split"]
    senses: list[SplitSense] = Field(min_length=2)

    @property
    def is_split(self) -> bool:
        """Return ``True`` because this command emits multiple sense records."""
        return True

    @model_validator(mode="after")
    def _check_unique_senses(self) -> SplitOverride:
        names = [s.sense for s in self.senses]
        if len(set(names)) != len(names):
            raise ValueError("Duplicate sense names in split override")
        return self

    def validate_against_spec(self, spec: LoadedSpec) -> None:
        """Verify every split sense closes to exactly one animacy tag."""
        label = self.key_label()
        for sense in self.senses:
            closed = _close_tags(sense.tags, spec, f"Override {label} sense {sense.sense!r}")
            animacy = closed & spec.animacy_tags
            if len(animacy) != 1:
                raise ValueError(
                    f"Override {label} sense {sense.sense!r} must close to exactly 1 "
                    f"animacy tag, got {sorted(animacy)}"
                )

    def apply(
        self,
        record: NounRecord,
        raw_tags: frozenset[str],
        spec: LoadedSpec,
    ) -> list[NounRecord]:
        """Expand ``record`` into one sense-scoped ``NounRecord`` per branch."""
        _ = raw_tags
        label = f"{record.id!r} ({self.key_label()})"
        split_records: list[NounRecord] = []
        for sense in self.senses:
            closed = _close_tags(
                sense.tags,
                spec,
                f"Split override {label} sense {sense.sense!r}",
            )
            animacy = closed & spec.animacy_tags
            if len(animacy) != 1:
                raise ValueError(
                    f"Split override {label} sense {sense.sense!r} must resolve to "
                    f"exactly 1 animacy tag, got {sorted(animacy)}"
                )
            meanings = (
                list(sense.meanings) if sense.meanings is not None else list(record.meanings)
            )
            split_records.append(
                record.model_copy(
                    update={
                        "id": f"{record.id}#{sense.sense}",
                        "meanings": meanings,
                        "semantic_tags": sorted(closed),
                    }
                )
            )
        return split_records


SemanticOverride = Annotated[
    SetOverride | AddOverride | RemoveOverride | SplitOverride,
    Field(discriminator="op"),
]


class SemanticOverridesFile(BaseModel):
    """Top-level schema for ``data-pipeline/config/noun_semantic_overrides.json``."""

    model_config = ConfigDict(extra="forbid")

    version: Literal[1]
    overrides: list[SemanticOverride]


@dataclass(frozen=True)
class LoadedSemanticOverrides:
    """Validated semantic overrides paired with their SHA-256 hash.

    Attributes:
        overrides: Validated override commands in declaration order.
        sha256: Lowercase SHA-256 hex digest of the source file or canonical JSON.
        path: Optional filesystem path from which overrides were loaded.
    """

    overrides: tuple[SemanticOverride, ...]
    sha256: str
    path: Path | None = None


def default_noun_overrides_path() -> Path:
    """Resolve ``data-pipeline/config/noun_semantic_overrides.json`` from CWD or package root."""
    for candidate in (
        Path("config/noun_semantic_overrides.json"),
        Path("data-pipeline/config/noun_semantic_overrides.json"),
    ):
        if candidate.is_file():
            return candidate.resolve()
    return (
        Path(__file__).resolve().parents[3] / "config/noun_semantic_overrides.json"
    ).resolve()


def _validate_override_rules(
    overrides: Sequence[SemanticOverride],
    spec: LoadedSpec,
) -> None:
    """Enforce key uniqueness, non-overlapping scoping, and self-contained animacy rules."""
    seen_keys: set[tuple[str, str, int | None]] = set()
    broad_word_readings: set[tuple[str, str]] = set()
    scoped_word_readings: set[tuple[str, str]] = set()

    for ov in overrides:
        label = ov.key_label()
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

        ov.validate_against_spec(spec)


def load_noun_semantic_overrides(path: Path, spec: LoadedSpec) -> LoadedSemanticOverrides:
    """Load, validate, and hash a ``noun_semantic_overrides.json`` file against ``spec``.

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
    """Validate an in-memory sequence of override commands and compute a deterministic hash.

    Args:
        overrides: Override command instances to validate.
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
