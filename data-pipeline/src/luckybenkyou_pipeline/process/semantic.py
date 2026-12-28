"""Offline semantic tagging for vocabulary nouns via Japanese WordNet (WN-JA)."""

from __future__ import annotations

import hashlib
import importlib.metadata
import json
import re
from collections import deque
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

import wn

from luckybenkyou_pipeline.fetch.wordnet import (
    OEWN_LEXICON,
    WN_JA_LEXICON,
    installed_lexicon_specs,
    wn_data_dir,
)
from luckybenkyou_pipeline.models.vocab import NounRecord, VocabRecord
from luckybenkyou_pipeline.process.semantic_overrides import (
    AddOverride,
    LoadedSemanticOverrides,
    RemoveOverride,
    SemanticOverride,
    SetOverride,
    SplitOverride,
    format_override_key,
)
from luckybenkyou_pipeline.spec import LoadedSpec

_STOPWORDS = frozenset({"the", "and", "for", "with", "that", "this", "from", "one"})
_POLITE_PREFIXES = ("お", "ご")


class MissingWordNetError(RuntimeError):
    """Raised when required pinned WordNet lexicons are missing from data_dir."""


class SemanticLookup(Protocol):
    """Interface for offline noun semantic tag lookups."""

    def lookup(self, word: str, reading: str, meanings: Sequence[str]) -> frozenset[str]:
        """Return raw semantic tags (prior to closure) for a noun entry."""
        ...

    def provenance(self) -> dict[str, Any]:
        """Return JSON-serializable provenance metadata for manifest tracking."""
        ...


def default_anchor_map_path() -> Path:
    """Resolve ``data-pipeline/config/wn_anchor_map.json`` from CWD or package location."""
    for candidate in (
        Path("config/wn_anchor_map.json"),
        Path("data-pipeline/config/wn_anchor_map.json"),
    ):
        if candidate.is_file():
            return candidate.resolve()
    return (Path(__file__).resolve().parents[3] / "config/wn_anchor_map.json").resolve()


def load_anchor_map(path: Path, valid_tags: frozenset[str]) -> dict[str, tuple[str, ...]]:
    """Load and validate an OEWN synset-to-semantic-tags anchor mapping file.

    Args:
        path: Path to ``wn_anchor_map.json``.
        valid_tags: Canonical tag names from ``spec/semantic-tags.yaml``.

    Returns:
        Mapping from OEWN synset ID to a tuple of validated tag names.

    Raises:
        ValueError: If any anchor maps to an empty list or unknown semantic tag.
    """
    raw = json.loads(path.read_text(encoding="utf-8"))
    anchors_raw = raw.get("anchors")
    if not isinstance(anchors_raw, dict) or not anchors_raw:
        raise ValueError(f"Anchor map {path} must define a non-empty 'anchors' mapping")

    anchors: dict[str, tuple[str, ...]] = {}
    for syn_id, tags in anchors_raw.items():
        if not isinstance(tags, list) or not tags:
            raise ValueError(f"Anchor {syn_id!r} in {path} must map to a non-empty tag list")
        unknown = [t for t in tags if t not in valid_tags]
        if unknown:
            raise ValueError(
                f"Anchor {syn_id!r} in {path} references unknown semantic tag(s): {unknown}"
            )
        anchors[str(syn_id)] = tuple(str(t) for t in tags)
    return anchors


def _english_tokens(texts: Sequence[str]) -> set[str]:
    tokens: set[str] = set()
    for text in texts:
        for tok in re.findall(r"[a-z]+", text.lower()):
            if len(tok) >= 3 and tok not in _STOPWORDS:
                tokens.add(tok)
    return tokens


class WnJaLookup:
    """Offline Japanese WordNet + OEWN hypernym tagger implementing :class:`SemanticLookup`."""

    def __init__(
        self,
        wn_dir: Path,
        spec: LoadedSpec,
        anchor_map_path: Path | None = None,
        ja_lexicon: str = WN_JA_LEXICON,
        expand_lexicon: str = OEWN_LEXICON,
    ) -> None:
        """Initialize the WN-JA lookup against an offline WordNet database directory."""
        self._wn_dir = wn_dir
        self._ja_lexicon = ja_lexicon
        self._expand_lexicon = expand_lexicon

        resolved_map = anchor_map_path or default_anchor_map_path()
        self._anchors = load_anchor_map(resolved_map, spec.semantic_tags)
        self._anchor_map_sha256 = hashlib.sha256(resolved_map.read_bytes()).hexdigest()
        self._wn_version = importlib.metadata.version("wn")

        installed = installed_lexicon_specs(wn_dir)
        missing = [lex for lex in (ja_lexicon, expand_lexicon) if lex not in installed]
        if missing:
            raise MissingWordNetError(
                f"Missing WordNet lexicon(s) {missing} in {wn_dir}; run `pipeline fetch` first"
            )

        with wn_data_dir(wn_dir):
            self._ja = wn.Wordnet(lexicon=ja_lexicon, expand=expand_lexicon)
            self._expand = wn.Wordnet(lexicon=expand_lexicon)

    def _lookup_ja_synsets(self, word: str, reading: str) -> list[wn.Synset]:
        syns = self._ja.synsets(word, pos="n")
        if syns:
            return syns
        if reading and reading != word:
            syns = self._ja.synsets(reading, pos="n")
            if syns:
                return syns
        for prefix in _POLITE_PREFIXES:
            if word.startswith(prefix) and len(word) > 1:
                syns = self._ja.synsets(word[1:], pos="n")
                if syns:
                    return syns
        return []

    def _nearest_anchor_tags(self, synset: wn.Synset) -> set[str]:
        """Walk all hypernym branches via BFS, stopping each branch at its nearest anchor."""
        visited: set[str] = {synset.id}
        queue: deque[wn.Synset] = deque([synset])
        found: set[str] = set()
        while queue:
            cur = queue.popleft()
            if cur.id in self._anchors:
                found.update(self._anchors[cur.id])
                continue
            for hyp in cur.hypernyms():
                if hyp.id not in visited:
                    visited.add(hyp.id)
                    queue.append(hyp)
        return found

    def lookup(self, word: str, reading: str, meanings: Sequence[str]) -> frozenset[str]:
        """Look up raw semantic tags for a noun using gloss filtering and hypernym anchors."""
        # Re-scope wn_config.data_directory on every call because wn resolves
        # the SQLite path dynamically per query rather than pinning it at __init__.
        with wn_data_dir(self._wn_dir):
            ja_syns = self._lookup_ja_synsets(word, reading)
            if not ja_syns:
                return frozenset()

            target_syns: list[wn.Synset] = []
            for syn in ja_syns:
                if syn.ili:
                    target_syns.extend(self._expand.synsets(ili=syn.ili))
            if not target_syns:
                return frozenset()

            # Prefer senses whose English lemmas overlap OpenJLPT glosses to avoid
            # pulling unrelated metaphorical senses (e.g., 犬 -> "spy" -> person).
            meaning_tokens = _english_tokens(meanings)
            if meaning_tokens:
                filtered = [
                    syn
                    for syn in target_syns
                    if meaning_tokens & _english_tokens(syn.lemmas())
                ]
                if filtered:
                    target_syns = filtered

            tags: set[str] = set()
            for syn in target_syns:
                tags.update(self._nearest_anchor_tags(syn))
            return frozenset(tags)

    def provenance(self) -> dict[str, Any]:
        """Return pinned WordNet lexicon and anchor-map provenance."""
        return {
            "source": "wn-ja",
            "ja_lexicon": self._ja_lexicon,
            "expand_lexicon": self._expand_lexicon,
            "wn_version": self._wn_version,
            "anchor_map_sha256": self._anchor_map_sha256,
        }


class FixtureLookup:
    """Deterministic in-memory :class:`SemanticLookup` implementation for offline tests."""

    def __init__(
        self,
        mapping: Mapping[str, Sequence[str]],
        *,
        source_name: str = "fixture",
    ) -> None:
        """Initialize the fixture lookup with an explicit word-to-tags mapping."""
        self._mapping = {k: frozenset(v) for k, v in mapping.items()}
        self._source_name = source_name

    def lookup(self, word: str, reading: str, meanings: Sequence[str]) -> frozenset[str]:
        """Look up fixture tags by ``word`` (falling back to ``reading``)."""
        _ = meanings
        if word in self._mapping:
            return self._mapping[word]
        return self._mapping.get(reading, frozenset())

    def provenance(self) -> dict[str, Any]:
        """Return deterministic fixture provenance metadata."""
        return {"source": self._source_name, "entry_count": len(self._mapping)}


@dataclass(frozen=True)
class TaggingReport:
    """Summary of offline noun semantic tagging outcomes.

    Attributes:
        total_nouns: Total output ``NounRecord`` count evaluated (including split senses).
        tagged_nouns: Count of output nouns assigned valid closed semantic tags.
        unmatched_nouns: Noun IDs with zero animacy tags after closure.
        conflict_nouns: Noun IDs left untagged due to conflicting animacy tags.
        overridden_nouns: Input nouns matched by a semantic override rule.
        split_nouns: Input nouns expanded into multiple sense-scoped records.
        unmatched_overrides: Formatted override keys matching zero nouns in this build.
    """

    total_nouns: int
    tagged_nouns: int
    unmatched_nouns: tuple[str, ...]
    conflict_nouns: tuple[str, ...]
    overridden_nouns: int = 0
    split_nouns: int = 0
    unmatched_overrides: tuple[str, ...] = ()

    def summary(self) -> dict[str, int]:
        """Return compact numeric counts for manifest and dataset_versions.summary."""
        return {
            "total_nouns": self.total_nouns,
            "tagged_nouns": self.tagged_nouns,
            "unmatched_nouns": len(self.unmatched_nouns),
            "conflict_nouns": len(self.conflict_nouns),
            "overridden_nouns": self.overridden_nouns,
            "split_nouns": self.split_nouns,
            "unmatched_overrides": len(self.unmatched_overrides),
        }


def _close_tag_set(raw_tags: Sequence[str] | frozenset[str], spec: LoadedSpec) -> set[str]:
    closed: set[str] = set()
    for tag in raw_tags:
        closed.update(spec.semantic_closures[tag])
    return closed


def _match_overrides(
    vocab: Sequence[VocabRecord],
    overrides: LoadedSemanticOverrides | None,
) -> tuple[dict[str, SemanticOverride], tuple[str, ...]]:
    """Index overrides to matching NounRecord IDs and collect unmatched keys."""
    if overrides is None or not overrides.overrides:
        return {}, ()

    nouns = [r for r in vocab if isinstance(r, NounRecord)]
    by_wr: dict[tuple[str, str], list[NounRecord]] = {}
    by_wr_jmdict: dict[tuple[str, str, int], list[NounRecord]] = {}
    for noun in nouns:
        by_wr.setdefault((noun.word, noun.reading), []).append(noun)
        by_wr_jmdict.setdefault((noun.word, noun.reading, noun.jmdict_id), []).append(noun)

    matched_by_id: dict[str, SemanticOverride] = {}
    unmatched: list[str] = []
    for ov in overrides.overrides:
        if ov.jmdict_id is not None:
            hits = by_wr_jmdict.get((ov.word, ov.reading, ov.jmdict_id), [])
        else:
            hits = by_wr.get((ov.word, ov.reading), [])
            if len(hits) > 1:
                raise ValueError(
                    f"Semantic override {format_override_key(ov)} matches {len(hits)} nouns; "
                    "specify jmdict_id to disambiguate"
                )
        if not hits:
            unmatched.append(format_override_key(ov))
            continue
        for hit in hits:
            matched_by_id[hit.id] = ov
    return matched_by_id, tuple(unmatched)


def _apply_override(
    record: NounRecord,
    raw_tags: frozenset[str],
    override: SemanticOverride,
    spec: LoadedSpec,
) -> list[NounRecord]:
    """Apply one validated override rule to a NounRecord and enforce single animacy."""
    label = f"{record.id!r} ({format_override_key(override)})"
    if isinstance(override, SplitOverride):
        split_records: list[NounRecord] = []
        for sense in override.senses:
            closed = _close_tag_set(sense.tags, spec)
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

    if isinstance(override, SetOverride):
        candidate_tags: frozenset[str] = frozenset(override.tags)
    elif isinstance(override, AddOverride):
        candidate_tags = raw_tags | frozenset(override.tags)
    else:
        assert isinstance(override, RemoveOverride)
        remove_set = frozenset(override.tags)
        # Drop any raw tag whose closure intersects remove_set so removing a parent
        # like 'animate' also removes 'person' before re-computing closure.
        candidate_tags = frozenset(
            t for t in raw_tags if not (spec.semantic_closures[t] & remove_set)
        )

    closed = _close_tag_set(candidate_tags, spec)
    animacy = closed & spec.animacy_tags
    if len(animacy) != 1:
        raise ValueError(
            f"Override {label} (op={override.op!r}) must resolve to exactly 1 animacy tag, "
            f"got {sorted(animacy)}"
        )
    return [record.model_copy(update={"semantic_tags": sorted(closed)})]


def tag_nouns(
    vocab: Sequence[VocabRecord],
    lookup: SemanticLookup,
    spec: LoadedSpec,
    overrides: LoadedSemanticOverrides | None = None,
) -> tuple[list[VocabRecord], TaggingReport]:
    """Tag all ``NounRecord`` entries using ``lookup``, ``overrides``, and ``spec`` closures.

    Nouns without a matching override whose transitive closure contains zero or
    multiple animacy tags are left untagged (``semantic_tags=[]``, fail-closed)
    and recorded in the report. Matching overrides are authoritative and fail
    loudly if they produce zero or multiple animacy tags.

    Args:
        vocab: Normalized vocabulary records.
        lookup: Offline semantic tag lookup provider.
        spec: Loaded contract bundle containing ``semantic_tags`` and closures.
        overrides: Optional validated semantic overrides and sense splits.

    Returns:
        Tuple of ``(updated_vocab, TaggingReport)``.

    Raises:
        ValueError: If ``lookup`` returns unknown tags, an override without
            ``jmdict_id`` is ambiguous, or an override violates single-animacy rules.
    """
    matched_overrides, unmatched_overrides = _match_overrides(vocab, overrides)
    updated: list[VocabRecord] = []
    total_nouns = 0
    tagged_nouns = 0
    overridden_nouns = 0
    split_nouns = 0
    unmatched: list[str] = []
    conflicts: list[str] = []

    for record in vocab:
        if not isinstance(record, NounRecord):
            updated.append(record)
            continue

        raw_tags = lookup.lookup(record.word, record.reading, record.meanings)
        unknown = raw_tags - spec.semantic_tags
        if unknown:
            raise ValueError(
                f"Semantic lookup for {record.id!r} ({record.word}) returned unknown tag(s): "
                f"{sorted(unknown)}"
            )

        override = matched_overrides.get(record.id)
        if override is not None:
            overridden_nouns += 1
            if isinstance(override, SplitOverride):
                split_nouns += 1
            emitted = _apply_override(record, raw_tags, override, spec)
            total_nouns += len(emitted)
            tagged_nouns += len(emitted)
            updated.extend(emitted)
            continue

        total_nouns += 1
        closed = _close_tag_set(raw_tags, spec)
        animacy = closed & spec.animacy_tags
        if len(animacy) == 1:
            tagged_nouns += 1
            updated.append(record.model_copy(update={"semantic_tags": sorted(closed)}))
        elif len(animacy) > 1:
            conflicts.append(record.id)
            updated.append(record.model_copy(update={"semantic_tags": []}))
        else:
            unmatched.append(record.id)
            updated.append(record.model_copy(update={"semantic_tags": []}))

    report = TaggingReport(
        total_nouns=total_nouns,
        tagged_nouns=tagged_nouns,
        unmatched_nouns=tuple(unmatched),
        conflict_nouns=tuple(conflicts),
        overridden_nouns=overridden_nouns,
        split_nouns=split_nouns,
        unmatched_overrides=unmatched_overrides,
    )
    return updated, report
