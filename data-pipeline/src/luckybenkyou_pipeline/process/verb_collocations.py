"""Offline verb-argument collocation resolution via Japanese WordNet and overrides."""

from __future__ import annotations

import hashlib
import json
import re
from collections import deque
from collections.abc import Mapping, Sequence
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Protocol

import wn

from luckybenkyou_pipeline.fetch.wordnet import (
    OEWN_LEXICON,
    WN_JA_LEXICON,
    installed_lexicon_specs,
    wn_data_dir,
)
from luckybenkyou_pipeline.models.vocab import VerbRecord, VocabRecord
from luckybenkyou_pipeline.process.noun_semantics import MissingWordNetError
from luckybenkyou_pipeline.process.verb_collocation_overrides import VerbOverrideTable
from luckybenkyou_pipeline.spec import LoadedSpec

_VERB_STOPWORDS = frozenset(
    {"to", "be", "in", "on", "at", "of", "by", "or", "an", "as", "is", "it", "up", "the", "and"}
)


class VerbCollocationLookup(Protocol):
    """Interface for offline verb-argument collocation lookups."""

    def lookup(self, verb: VerbRecord) -> dict[str, tuple[str, ...]]:
        """Return base ``arg -> semantic_tags`` collocations for ``verb``."""
        ...

    def provenance(self) -> dict[str, Any]:
        """Return JSON-serializable metadata for build manifest tracking."""
        ...


def default_verb_anchor_map_path() -> Path:
    """Resolve ``data-pipeline/config/wn_verb_anchor_map.json`` from CWD or package location."""
    for candidate in (
        Path("config/wn_verb_anchor_map.json"),
        Path("data-pipeline/config/wn_verb_anchor_map.json"),
    ):
        if candidate.is_file():
            return candidate.resolve()
    return (Path(__file__).resolve().parents[3] / "config/wn_verb_anchor_map.json").resolve()


def load_verb_anchor_map(
    path: Path,
    spec: LoadedSpec,
) -> dict[str, dict[str, tuple[str, ...]]]:
    """Load and validate ``wn_verb_anchor_map.json`` against ``spec``."""
    raw = json.loads(path.read_text(encoding="utf-8"))
    anchors_raw = raw.get("anchors")
    if not isinstance(anchors_raw, dict) or not anchors_raw:
        raise ValueError(f"Verb anchor map {path} must define a non-empty 'anchors' mapping")

    anchors: dict[str, dict[str, tuple[str, ...]]] = {}
    for syn_id, arg_map in anchors_raw.items():
        if not isinstance(arg_map, dict) or not arg_map:
            raise ValueError(f"Verb anchor {syn_id!r} in {path} must map to a non-empty arg map")
        parsed_args: dict[str, tuple[str, ...]] = {}
        for arg, tags in arg_map.items():
            if arg not in spec.collocation_args:
                raise ValueError(
                    f"Verb anchor {syn_id!r} in {path} references unknown arg {arg!r}"
                )
            if not isinstance(tags, list) or not tags:
                raise ValueError(
                    f"Verb anchor {syn_id!r} arg {arg!r} in {path} must map to a non-empty tag list"
                )
            unknown = [t for t in tags if t not in spec.semantic_tags]
            if unknown:
                raise ValueError(
                    f"Verb anchor {syn_id!r} arg {arg!r} in {path} references unknown "
                    f"tag(s): {unknown}"
                )
            parsed_args[str(arg)] = tuple(str(t) for t in tags)
        anchors[str(syn_id)] = parsed_args
    return anchors


def _verb_english_tokens(texts: Sequence[str]) -> set[str]:
    """Extract English gloss tokens >= 2 chars (allowing 'go', 'do') minus stopwords."""
    tokens: set[str] = set()
    for text in texts:
        for tok in re.findall(r"[a-z]+", text.lower()):
            if len(tok) >= 2 and tok not in _VERB_STOPWORDS:
                tokens.add(tok)
    return tokens


def _candidate_verb_forms(word: str, reading: str) -> tuple[str, ...]:
    forms: list[str] = [word]
    if reading and reading != word:
        forms.append(reading)
    if word.endswith("する") and len(word) > 2:
        forms.append(f"{word[:-2]}+する")
    if reading and reading.endswith("する") and len(reading) > 2:
        plus_reading = f"{reading[:-2]}+する"
        if plus_reading not in forms:
            forms.append(plus_reading)
    return tuple(forms)


class WnJaVerbLookup:
    """Offline Japanese WordNet + OEWN verb hypernym lookup."""

    def __init__(
        self,
        wn_dir: Path,
        spec: LoadedSpec,
        anchor_map_path: Path | None = None,
        ja_lexicon: str = WN_JA_LEXICON,
        expand_lexicon: str = OEWN_LEXICON,
    ) -> None:
        """Initialize the WN-JA verb lookup against an offline WordNet directory."""
        resolved_map = anchor_map_path or default_verb_anchor_map_path()
        anchors = load_verb_anchor_map(resolved_map, spec)
        sha256 = hashlib.sha256(resolved_map.read_bytes()).hexdigest()

        installed = installed_lexicon_specs(wn_dir)
        missing = [lex for lex in (ja_lexicon, expand_lexicon) if lex not in installed]
        if missing:
            raise MissingWordNetError(
                f"Missing WordNet lexicon(s) {missing} in {wn_dir}; run `pipeline fetch` first"
            )

        with wn_data_dir(wn_dir):
            ja_wn = wn.Wordnet(lexicon=ja_lexicon, expand=expand_lexicon)
            expand_wn = wn.Wordnet(lexicon=expand_lexicon)

        self._init_common(ja_wn, expand_wn, anchors, sha256, wn_dir=wn_dir)

    def _init_common(
        self,
        ja_wn: Any,
        expand_wn: Any,
        anchors: dict[str, dict[str, tuple[str, ...]]],
        anchor_map_sha256: str,
        wn_dir: Path | None = None,
    ) -> None:
        self._ja = ja_wn
        self._expand = expand_wn
        self._anchors = anchors
        self.anchor_map_sha256 = anchor_map_sha256
        self._wn_dir = wn_dir

    @classmethod
    def from_wordnets(
        cls,
        ja_wn: Any,
        expand_wn: Any,
        anchor_map_path: Path,
        spec: LoadedSpec,
    ) -> WnJaVerbLookup:
        """Construct a lookup from pre-built or stub WordNet instances for offline tests."""
        anchors = load_verb_anchor_map(anchor_map_path, spec)
        sha256 = hashlib.sha256(anchor_map_path.read_bytes()).hexdigest()
        instance = cls.__new__(cls)
        instance._init_common(ja_wn, expand_wn, anchors, sha256)
        return instance

    def _lookup_ja_synsets(self, word: str, reading: str) -> list[Any]:
        for form in _candidate_verb_forms(word, reading):
            syns = self._ja.synsets(form, pos="v")
            if syns:
                return list(syns)
        return []

    def _expand_synset(self, ja_synset: Any) -> Any | None:
        ili = ja_synset.ili
        if ili is None:
            return None
        ili_id = getattr(ili, "id", ili)
        expanded = self._expand.synsets(ili=ili_id, pos="v")
        return expanded[0] if expanded else None

    def _filter_by_gloss(
        self,
        ja_synsets: Sequence[Any],
        meanings: Sequence[str],
    ) -> list[Any]:
        tokens = _verb_english_tokens(meanings)
        if not tokens:
            return list(ja_synsets)
        matched: list[Any] = []
        for syn in ja_synsets:
            exp = self._expand_synset(syn)
            if exp is None:
                continue
            gloss_text = " ".join([*exp.lemmas(), exp.definition() or ""])
            if tokens & _verb_english_tokens([gloss_text]):
                matched.append(syn)
        return matched if matched else list(ja_synsets)

    def _nearest_anchor_collocations(self, synset: Any) -> dict[str, set[str]]:
        visited: set[str] = {synset.id}
        queue: deque[Any] = deque([synset])
        found: dict[str, set[str]] = {}
        while queue:
            cur = queue.popleft()
            if cur.id in self._anchors:
                for arg, tags in self._anchors[cur.id].items():
                    found.setdefault(arg, set()).update(tags)
                continue
            for hyp in cur.hypernyms():
                if hyp.id not in visited:
                    visited.add(hyp.id)
                    queue.append(hyp)
        return found

    def lookup(self, verb: VerbRecord) -> dict[str, tuple[str, ...]]:
        """Look up OEWN hypernym-anchored argument collocations for ``verb``."""
        if self._wn_dir is not None:
            with wn_data_dir(self._wn_dir):
                return self._lookup_impl(verb)
        return self._lookup_impl(verb)

    def _lookup_impl(self, verb: VerbRecord) -> dict[str, tuple[str, ...]]:
        ja_syns = self._lookup_ja_synsets(verb.word, verb.reading)
        if not ja_syns:
            return {}
        selected = self._filter_by_gloss(ja_syns, verb.meanings)
        combined: dict[str, set[str]] = {}
        for syn in selected:
            exp = self._expand_synset(syn)
            if exp is None:
                continue
            for arg, tags in self._nearest_anchor_collocations(exp).items():
                combined.setdefault(arg, set()).update(tags)
        return {arg: tuple(sorted(tags)) for arg, tags in combined.items() if tags}

    def provenance(self) -> dict[str, Any]:
        """Return manifest metadata for this WordNet verb lookup."""
        return {"anchor_map_sha256": self.anchor_map_sha256}


class FixtureVerbLookup:
    """Deterministic in-memory verb collocation lookup for offline tests."""

    def __init__(
        self,
        mapping: Mapping[str | tuple[str, str], Mapping[str, Sequence[str]]],
    ) -> None:
        """Initialize the fixture lookup from a verb-to-collocations mapping."""
        self._mapping = {
            key: {arg: tuple(tags) for arg, tags in arg_map.items()}
            for key, arg_map in mapping.items()
        }
        self.anchor_map_sha256 = "fixture"

    def lookup(self, verb: VerbRecord) -> dict[str, tuple[str, ...]]:
        """Return fixture collocations by ``(word, reading)`` or ``word``."""
        if (verb.word, verb.reading) in self._mapping:
            return dict(self._mapping[(verb.word, verb.reading)])
        if verb.word in self._mapping:
            return dict(self._mapping[verb.word])
        return {}

    def provenance(self) -> dict[str, Any]:
        """Return fixture provenance metadata."""
        return {"anchor_map_sha256": self.anchor_map_sha256}


@dataclass(frozen=True)
class VerbCollocationReport:
    """Summary counts of verb collocation resolution across a build."""

    total_verbs: int
    mapped_verbs: int
    unmapped_verbs: int
    split_verbs_expanded: int
    by_source: dict[str, int]
    unmapped_sample: list[str]

    def to_dict(self) -> dict[str, Any]:
        """Serialize report counts for ``manifest.json``."""
        return asdict(self)


@dataclass(frozen=True)
class VerbCollocationTable:
    """Resolved per-verb collocations supporting feature-filtered ``when`` rules."""

    _verbs_by_id: dict[str, VerbRecord]
    _wn_by_id: dict[str, dict[str, tuple[str, ...]]]
    _split_by_id: dict[str, dict[str, frozenset[str]]]
    _overrides: VerbOverrideTable

    def tags_for(
        self,
        verb_id: str,
        driver_features: Mapping[str, str | None] | None,
        arg: str,
    ) -> frozenset[str] | None:
        """Return effective collocation tags for ``verb_id``, ``driver_features``, and ``arg``."""
        if verb_id in self._split_by_id:
            tags = self._split_by_id[verb_id].get(arg)
            return tags if tags else None
        verb = self._verbs_by_id.get(verb_id)
        if verb is None:
            return None
        resolved = self._overrides.apply_for_verb(
            word=verb.word,
            reading=verb.reading,
            jmdict_id=verb.jmdict_id,
            wn_tags=self._wn_by_id.get(verb_id, {}),
            driver_features=driver_features,
        )
        tags = resolved.get(arg)
        return tags if tags else None

    def all_tags_for(
        self,
        verb_id: str,
        driver_features: Mapping[str, str | None] | None = None,
    ) -> dict[str, frozenset[str]]:
        """Return all resolved ``arg -> tags`` collocations for ``verb_id``."""
        if verb_id in self._split_by_id:
            return dict(self._split_by_id[verb_id])
        verb = self._verbs_by_id.get(verb_id)
        if verb is None:
            return {}
        return self._overrides.apply_for_verb(
            word=verb.word,
            reading=verb.reading,
            jmdict_id=verb.jmdict_id,
            wn_tags=self._wn_by_id.get(verb_id, {}),
            driver_features=driver_features,
        )


def _classify_source(
    wn_tags: Mapping[str, Sequence[str]],
    rules: Sequence[Any],
    resolved: Mapping[str, frozenset[str]],
) -> str:
    if not resolved and not rules:
        return "unmapped"
    if rules:
        ops = {rule.op for rule in rules}
        if "set" in ops:
            return "override_set"
        if "add" in ops:
            return "override_add"
        if "remove" in ops:
            return "override_remove"
    if wn_tags:
        return "wn_ja"
    return "unmapped"


def resolve_verb_collocations(
    vocab_records: Sequence[VocabRecord],
    lookup: VerbCollocationLookup,
    overrides: VerbOverrideTable,
    spec: LoadedSpec,
) -> tuple[list[VocabRecord], VerbCollocationTable, VerbCollocationReport]:
    """Expand verb split overrides and resolve base collocations for all verbs."""
    _ = spec
    updated_records: list[VocabRecord] = []
    verbs_by_id: dict[str, VerbRecord] = {}
    wn_by_id: dict[str, dict[str, tuple[str, ...]]] = {}
    split_by_id: dict[str, dict[str, frozenset[str]]] = {}

    by_source: dict[str, int] = {
        "wn_ja": 0,
        "override_set": 0,
        "override_add": 0,
        "override_remove": 0,
        "override_split": 0,
        "unmapped": 0,
    }
    unmapped_sample: list[str] = []
    split_verbs_expanded = 0
    total_verbs = 0
    mapped_verbs = 0

    for record in vocab_records:
        if not isinstance(record, VerbRecord):
            updated_records.append(record)
            continue

        split_rule = overrides.match_split(record.word, record.reading, record.jmdict_id)
        if split_rule is not None:
            split_verbs_expanded += 1
            for sense in split_rule.senses:
                split_id = f"{record.id}#{sense.sense}"
                split_record = record.model_copy(
                    update={"id": split_id, "meanings": list(sense.meanings)}
                )
                updated_records.append(split_record)
                verbs_by_id[split_id] = split_record
                split_by_id[split_id] = {
                    arg: frozenset(tags) for arg, tags in sense.collocations.items()
                }
                total_verbs += 1
                mapped_verbs += 1
                by_source["override_split"] += 1
            continue

        updated_records.append(record)
        verbs_by_id[record.id] = record
        total_verbs += 1

        wn_tags = lookup.lookup(record)
        wn_by_id[record.id] = wn_tags
        rules = overrides.rules_for_verb(record.word, record.reading, record.jmdict_id)
        base_resolved = overrides.apply_for_verb(
            word=record.word,
            reading=record.reading,
            jmdict_id=record.jmdict_id,
            wn_tags=wn_tags,
            driver_features=None,
        )
        source = _classify_source(wn_tags, rules, base_resolved)
        by_source[source] += 1
        if base_resolved or any(rule.when for rule in rules):
            mapped_verbs += 1
        else:
            if len(unmapped_sample) < 25:
                unmapped_sample.append(record.word)

    table = VerbCollocationTable(
        _verbs_by_id=verbs_by_id,
        _wn_by_id=wn_by_id,
        _split_by_id=split_by_id,
        _overrides=overrides,
    )
    report = VerbCollocationReport(
        total_verbs=total_verbs,
        mapped_verbs=mapped_verbs,
        unmapped_verbs=total_verbs - mapped_verbs,
        split_verbs_expanded=split_verbs_expanded,
        by_source=by_source,
        unmapped_sample=unmapped_sample,
    )
    return updated_records, table, report
