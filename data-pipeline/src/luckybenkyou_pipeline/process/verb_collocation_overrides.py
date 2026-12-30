"""Deterministic verb collocation overrides, feature filters, and sense splitting."""

from __future__ import annotations

import hashlib
import json
import re
from abc import ABC, abstractmethod
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated, Any, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from luckybenkyou_pipeline.spec import LoadedSpec

_SENSE_SLUG_RE = re.compile(r"^[a-z0-9_-]+$")


def _validate_sense_slug(value: str) -> str:
    if not _SENSE_SLUG_RE.match(value):
        raise ValueError(f"sense {value!r} must match ^[a-z0-9_-]+$")
    return value


def _validate_meanings(value: list[str]) -> list[str]:
    if any(not item.strip() for item in value):
        raise ValueError("meanings must contain only non-empty strings")
    return value


def _validate_collocations_map(value: dict[str, list[str]]) -> dict[str, list[str]]:
    for arg, tags in value.items():
        if not arg:
            raise ValueError("collocation arg key must be non-empty")
        if not tags:
            raise ValueError(f"collocations[{arg!r}] must contain at least one semantic tag")
        if len(set(tags)) != len(tags):
            raise ValueError(f"collocations[{arg!r}] must not contain duplicate semantic tags")
    return value


def _validate_when_map(value: dict[str, str] | None) -> dict[str, str] | None:
    if value is not None and not value:
        raise ValueError("when filter must not be an empty mapping")
    return value


SenseSlug = Annotated[str, Field(min_length=1), AfterValidator(_validate_sense_slug)]
NonEmptyMeanings = Annotated[list[str], Field(min_length=1), AfterValidator(_validate_meanings)]
CollocationsMap = Annotated[dict[str, list[str]], AfterValidator(_validate_collocations_map)]
WhenFilter = Annotated[dict[str, str] | None, AfterValidator(_validate_when_map)]


def _canonical_when(when: Mapping[str, str] | None) -> tuple[tuple[str, str], ...]:
    if not when:
        return ()
    return tuple(sorted((str(k), str(v)) for k, v in when.items()))


def _valid_verb_features(spec: LoadedSpec) -> dict[str, frozenset[str]]:
    features_cfg: dict[str, Any] = spec.forms["features"]
    valid: dict[str, frozenset[str]] = {}
    for feature_name, cfg in features_cfg.items():
        allowed = set(cfg.get("v1_supported", ())) | set(cfg.get("reserved", ()))
        valid[str(feature_name)] = frozenset(str(v) for v in allowed)
    return valid


def _validate_collocations_against_spec(
    collocations: Mapping[str, Sequence[str]],
    spec: LoadedSpec,
    context: str,
) -> None:
    for arg, tags in collocations.items():
        if arg not in spec.collocation_args:
            raise ValueError(f"{context} references unknown collocation arg {arg!r}")
        unknown = set(tags) - spec.semantic_tags
        if unknown:
            raise ValueError(
                f"{context} references unknown semantic tag(s) for {arg!r}: {sorted(unknown)}"
            )


def _validate_when_against_spec(
    when: Mapping[str, str] | None,
    valid_features: Mapping[str, frozenset[str]],
    context: str,
) -> None:
    if not when:
        return
    for key, value in when.items():
        allowed = valid_features.get(key)
        if allowed is None:
            raise ValueError(f"{context} when filter references unknown verb feature {key!r}")
        if value not in allowed:
            raise ValueError(
                f"{context} when filter has invalid value {value!r} for feature {key!r}"
            )


class _BaseVerbOverride(BaseModel, ABC):
    """Abstract command base for verb collocation override rules."""

    model_config = ConfigDict(extra="forbid")

    word: str = Field(min_length=1)
    reading: str = Field(min_length=1)
    jmdict_id: int | None = Field(default=None, ge=1)
    when: WhenFilter = None
    note: str | None = None

    def key_label(self) -> str:
        """Format this override's key for diagnostics."""
        base = f"{self.word} ({self.reading}"
        if self.jmdict_id is not None:
            base += f", jmdict_id={self.jmdict_id}"
        if self.when:
            when_str = ", ".join(f"{k}={v}" for k, v in sorted(self.when.items()))
            base += f", when={{{when_str}}}"
        return f"{base})"

    @property
    def is_split(self) -> bool:
        """Return whether this rule splits one verb entry into multiple senses."""
        return False

    @abstractmethod
    def validate_against_spec(
        self,
        spec: LoadedSpec,
        valid_features: Mapping[str, frozenset[str]],
    ) -> None:
        """Validate args, semantic tags, and feature filters against ``spec``."""


class VerbSetOverride(_BaseVerbOverride):
    """Replace a verb's collocation map with an explicit argument-to-tags map."""

    op: Literal["set"]
    collocations: CollocationsMap

    def validate_against_spec(
        self,
        spec: LoadedSpec,
        valid_features: Mapping[str, frozenset[str]],
    ) -> None:
        """Validate ``collocations`` and ``when`` against ``spec``."""
        label = f"Verb override {self.key_label()} (op='set')"
        _validate_collocations_against_spec(self.collocations, spec, label)
        _validate_when_against_spec(self.when, valid_features, label)


class VerbAddOverride(_BaseVerbOverride):
    """Add argument semantic tags onto WordNet or base collocations."""

    op: Literal["add"]
    collocations: CollocationsMap

    def validate_against_spec(
        self,
        spec: LoadedSpec,
        valid_features: Mapping[str, frozenset[str]],
    ) -> None:
        """Validate ``collocations`` and ``when`` against ``spec``."""
        label = f"Verb override {self.key_label()} (op='add')"
        _validate_collocations_against_spec(self.collocations, spec, label)
        _validate_when_against_spec(self.when, valid_features, label)


class VerbRemoveOverride(_BaseVerbOverride):
    """Remove argument semantic tags from WordNet or base collocations."""

    op: Literal["remove"]
    collocations: CollocationsMap

    def validate_against_spec(
        self,
        spec: LoadedSpec,
        valid_features: Mapping[str, frozenset[str]],
    ) -> None:
        """Validate ``collocations`` and ``when`` against ``spec``."""
        label = f"Verb override {self.key_label()} (op='remove')"
        _validate_collocations_against_spec(self.collocations, spec, label)
        _validate_when_against_spec(self.when, valid_features, label)


class VerbSplitSense(BaseModel):
    """One sense definition produced by a :class:`VerbSplitOverride`."""

    model_config = ConfigDict(extra="forbid")

    sense: SenseSlug
    meanings: NonEmptyMeanings
    collocations: CollocationsMap


class VerbSplitOverride(_BaseVerbOverride):
    """Split one polysemous verb entry into sense-specific ``<id>#<sense>`` records."""

    op: Literal["split"]
    senses: list[VerbSplitSense] = Field(min_length=2)

    @property
    def is_split(self) -> bool:
        """Return True because this command expands one verb into multiple senses."""
        return True

    def validate_against_spec(
        self,
        spec: LoadedSpec,
        valid_features: Mapping[str, frozenset[str]],
    ) -> None:
        """Validate that ``when`` is unset, sense slugs are unique, and tags exist."""
        _ = valid_features
        label = f"Verb override {self.key_label()} (op='split')"
        if self.when is not None:
            raise ValueError(f"{label} must not define a 'when' filter")
        seen_senses: set[str] = set()
        for sense in self.senses:
            if sense.sense in seen_senses:
                raise ValueError(f"{label} defines duplicate sense {sense.sense!r}")
            seen_senses.add(sense.sense)
            _validate_collocations_against_spec(
                sense.collocations,
                spec,
                f"{label} sense {sense.sense!r}",
            )


VerbCollocationOverride = Annotated[
    VerbSetOverride | VerbAddOverride | VerbRemoveOverride | VerbSplitOverride,
    Field(discriminator="op"),
]


class _VerbOverridesFile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: Literal[1]
    overrides: list[VerbCollocationOverride] = Field(default_factory=list)


def _apply_rule_to_map(
    rule: VerbSetOverride | VerbAddOverride | VerbRemoveOverride,
    current: dict[str, set[str]],
) -> dict[str, set[str]]:
    if isinstance(rule, VerbSetOverride):
        return {arg: set(tags) for arg, tags in rule.collocations.items()}
    updated = {arg: set(tags) for arg, tags in current.items()}
    if isinstance(rule, VerbAddOverride):
        for arg, tags in rule.collocations.items():
            updated.setdefault(arg, set()).update(tags)
        return updated
    for arg, tags in rule.collocations.items():
        if arg in updated:
            updated[arg].difference_update(tags)
            if not updated[arg]:
                del updated[arg]
    return updated


def _when_matches(when: Mapping[str, str], features: Mapping[str, str | None]) -> bool:
    return all(features.get(key) == val for key, val in when.items())


@dataclass(frozen=True)
class VerbOverrideTable:
    """Validated verb collocation overrides indexed by ``(word, reading)`` and ``jmdict_id``."""

    sha256: str
    count: int
    split_rules: tuple[VerbSplitOverride, ...]
    _by_jmdict: dict[int, tuple[VerbSetOverride | VerbAddOverride | VerbRemoveOverride, ...]]
    _by_word_reading: dict[
        tuple[str, str], tuple[VerbSetOverride | VerbAddOverride | VerbRemoveOverride, ...]
    ]
    _split_by_jmdict: dict[int, VerbSplitOverride]
    _split_by_word_reading: dict[tuple[str, str], VerbSplitOverride]

    def match_split(self, word: str, reading: str, jmdict_id: int) -> VerbSplitOverride | None:
        """Return a matching split rule for a verb entry, if any."""
        if jmdict_id in self._split_by_jmdict:
            return self._split_by_jmdict[jmdict_id]
        return self._split_by_word_reading.get((word, reading))

    def rules_for_verb(
        self,
        word: str,
        reading: str,
        jmdict_id: int,
    ) -> tuple[VerbSetOverride | VerbAddOverride | VerbRemoveOverride, ...]:
        """Return non-split override rules matching a verb entry."""
        if jmdict_id in self._by_jmdict:
            return self._by_jmdict[jmdict_id]
        return self._by_word_reading.get((word, reading), ())

    def explicit_set_rules_for_word(
        self,
        word: str,
        reading: str | None = None,
    ) -> tuple[VerbSetOverride, ...]:
        """Return base ``set`` override rules for offline linting without WordNet."""
        if reading is not None:
            return tuple(
                rule
                for rule in self._by_word_reading.get((word, reading), ())
                if isinstance(rule, VerbSetOverride) and not rule.when
            )
        return tuple(
            rule
            for (rw, _), group in self._by_word_reading.items()
            if rw == word
            for rule in group
            if isinstance(rule, VerbSetOverride) and not rule.when
        )

    def apply_for_verb(
        self,
        word: str,
        reading: str,
        jmdict_id: int,
        wn_tags: Mapping[str, Iterable[str]],
        driver_features: Mapping[str, str | None] | None = None,
    ) -> dict[str, frozenset[str]]:
        """Resolve effective collocation tags for a verb and optional feature bundle.

        Applies any base rule (``when is None``) onto ``wn_tags`` first, then applies at
        most one matching feature-filtered rule. Raises ``ValueError`` if multiple
        ``when`` rules match ``driver_features`` simultaneously.
        """
        current: dict[str, set[str]] = {
            arg: set(tags) for arg, tags in wn_tags.items() if tags
        }
        rules = self.rules_for_verb(word, reading, jmdict_id)
        if not rules:
            return {arg: frozenset(tags) for arg, tags in current.items() if tags}

        base_rules = [rule for rule in rules if not rule.when]
        for rule in base_rules:
            current = _apply_rule_to_map(rule, current)

        if driver_features is not None:
            when_matches = [
                rule for rule in rules if rule.when and _when_matches(rule.when, driver_features)
            ]
            if len(when_matches) > 1:
                labels = ", ".join(rule.key_label() for rule in when_matches)
                raise ValueError(
                    f"Ambiguous verb collocation 'when' overrides for {word} ({reading}): {labels}"
                )
            if len(when_matches) == 1:
                current = _apply_rule_to_map(when_matches[0], current)

        return {arg: frozenset(tags) for arg, tags in current.items() if tags}


def _build_override_table(
    rules: Sequence[VerbCollocationOverride],
    spec: LoadedSpec,
    sha256: str,
) -> VerbOverrideTable:
    valid_features = _valid_verb_features(spec)
    seen_keys: set[tuple[str, str, int | None, tuple[tuple[str, str], ...]]] = set()
    by_wr_all: dict[tuple[str, str], list[VerbCollocationOverride]] = {}

    for rule in rules:
        rule.validate_against_spec(spec, valid_features)
        by_wr_all.setdefault((rule.word, rule.reading), []).append(rule)

    for wr_key, group in by_wr_all.items():
        has_split = any(rule.is_split for rule in group)
        if has_split and len(group) > 1:
            raise ValueError(
                f"Verb {wr_key[0]} ({wr_key[1]}) cannot mix 'split' with other collocation rules"
            )
        has_scoped = any(rule.jmdict_id is not None for rule in group)
        has_broad = any(rule.jmdict_id is None for rule in group)
        if has_scoped and has_broad:
            raise ValueError(
                f"Verb {wr_key[0]} ({wr_key[1]}) cannot mix broad and jmdict_id-scoped rules"
            )

    for rule in rules:
        key = (rule.word, rule.reading, rule.jmdict_id, _canonical_when(rule.when))
        if key in seen_keys:
            raise ValueError(f"Duplicate verb collocation override key for {rule.key_label()}")
        seen_keys.add(key)

    split_rules: list[VerbSplitOverride] = []
    by_jmdict: dict[int, list[VerbSetOverride | VerbAddOverride | VerbRemoveOverride]] = {}
    by_wr: dict[tuple[str, str], list[VerbSetOverride | VerbAddOverride | VerbRemoveOverride]] = {}
    split_by_jmdict: dict[int, VerbSplitOverride] = {}
    split_by_wr: dict[tuple[str, str], VerbSplitOverride] = {}

    for wr_key, group in by_wr_all.items():

        for rule in group:
            if isinstance(rule, VerbSplitOverride):
                split_rules.append(rule)
                if rule.jmdict_id is not None:
                    split_by_jmdict[rule.jmdict_id] = rule
                else:
                    split_by_wr[wr_key] = rule
            else:
                if rule.jmdict_id is not None:
                    by_jmdict.setdefault(rule.jmdict_id, []).append(rule)
                else:
                    by_wr.setdefault(wr_key, []).append(rule)

    return VerbOverrideTable(
        sha256=sha256,
        count=len(rules),
        split_rules=tuple(split_rules),
        _by_jmdict={k: tuple(v) for k, v in by_jmdict.items()},
        _by_word_reading={k: tuple(v) for k, v in by_wr.items()},
        _split_by_jmdict=split_by_jmdict,
        _split_by_word_reading=split_by_wr,
    )


def verb_overrides_from_models(
    overrides: Sequence[VerbCollocationOverride],
    spec: LoadedSpec,
) -> VerbOverrideTable:
    """Build a validated :class:`VerbOverrideTable` from in-memory override models."""
    payload = json.dumps(
        [rule.model_dump(mode="json") for rule in overrides],
        sort_keys=True,
        ensure_ascii=False,
    ).encode("utf-8")
    return _build_override_table(overrides, spec, hashlib.sha256(payload).hexdigest())


def default_verb_overrides_path() -> Path:
    """Resolve ``data-pipeline/config/verb_collocation_overrides.json`` from CWD or package."""
    for candidate in (
        Path("config/verb_collocation_overrides.json"),
        Path("data-pipeline/config/verb_collocation_overrides.json"),
    ):
        if candidate.is_file():
            return candidate.resolve()
    return (
        Path(__file__).resolve().parents[3] / "config/verb_collocation_overrides.json"
    ).resolve()


def load_verb_overrides(path: Path, spec: LoadedSpec) -> VerbOverrideTable:
    """Load and validate ``verb_collocation_overrides.json`` against ``spec``."""
    raw_bytes = path.read_bytes()
    parsed = _VerbOverridesFile.model_validate_json(raw_bytes.decode("utf-8"))
    return _build_override_table(
        parsed.overrides,
        spec,
        hashlib.sha256(raw_bytes).hexdigest(),
    )
