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
        total_nouns: Total ``NounRecord`` count evaluated.
        tagged_nouns: Count of nouns assigned valid closed semantic tags.
        unmatched_nouns: Noun IDs with zero animacy tags after closure.
        conflict_nouns: Noun IDs left untagged due to conflicting animacy tags.
    """

    total_nouns: int
    tagged_nouns: int
    unmatched_nouns: tuple[str, ...]
    conflict_nouns: tuple[str, ...]

    def summary(self) -> dict[str, int]:
        """Return compact numeric counts for manifest and dataset_versions.summary."""
        return {
            "total_nouns": self.total_nouns,
            "tagged_nouns": self.tagged_nouns,
            "unmatched_nouns": len(self.unmatched_nouns),
            "conflict_nouns": len(self.conflict_nouns),
        }


def tag_nouns(
    vocab: Sequence[VocabRecord],
    lookup: SemanticLookup,
    spec: LoadedSpec,
) -> tuple[list[VocabRecord], TaggingReport]:
    """Tag all ``NounRecord`` entries using ``lookup`` and ``spec`` implication closures.

    Nouns whose transitive closure contains zero or multiple animacy tags are
    left untagged (``semantic_tags=[]``, fail-closed) and recorded in the report.

    Args:
        vocab: Normalized vocabulary records.
        lookup: Offline semantic tag lookup provider.
        spec: Loaded contract bundle containing ``semantic_tags`` and closures.

    Returns:
        Tuple of ``(updated_vocab, TaggingReport)``.

    Raises:
        ValueError: If ``lookup`` returns any tag not defined in ``spec.semantic_tags``.
    """
    updated: list[VocabRecord] = []
    total_nouns = 0
    tagged_nouns = 0
    unmatched: list[str] = []
    conflicts: list[str] = []

    for record in vocab:
        if not isinstance(record, NounRecord):
            updated.append(record)
            continue

        total_nouns += 1
        raw_tags = lookup.lookup(record.word, record.reading, record.meanings)
        unknown = raw_tags - spec.semantic_tags
        if unknown:
            raise ValueError(
                f"Semantic lookup for {record.id!r} ({record.word}) returned unknown tag(s): "
                f"{sorted(unknown)}"
            )

        closed: set[str] = set()
        for tag in raw_tags:
            closed.update(spec.semantic_closures[tag])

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
    )
    return updated, report
