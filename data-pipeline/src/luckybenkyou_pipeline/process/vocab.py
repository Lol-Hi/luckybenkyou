"""Normalize raw OpenJLPT vocabulary records into LuckyBenkyou vocab models."""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from pydantic import BaseModel, ConfigDict

from luckybenkyou_pipeline.models.vocab import (
    AdjectiveRecord,
    AdverbRecord,
    JLPTLevel,
    NounRecord,
    NounSubtype,
    VerbRecord,
    VocabRecord,
)

NOUN_POS: tuple[NounSubtype, ...] = ("n", "n-pref", "n-suf", "num", "pn")
_NOUN_SUBTYPE_MAP: dict[str, NounSubtype] = {pos: pos for pos in NOUN_POS}

VERB_POS = frozenset(
    {
        "v1",
        "v1-s",
        "v5aru",
        "v5b",
        "v5g",
        "v5k",
        "v5k-s",
        "v5m",
        "v5n",
        "v5r",
        "v5r-i",
        "v5s",
        "v5t",
        "v5u",
        "v5u-s",
        "vk",
        "vs",
        "vs-i",
        "vs-s",
    }
)
ADJ_POS = frozenset({"adj-i", "adj-ix", "adj-na"})
ADV_POS = frozenset({"adv", "adv-to"})


class RawOpenJLPTEntry(BaseModel):
    """Typed representation of a raw OpenJLPT JSON vocabulary entry."""

    model_config = ConfigDict(extra="ignore")

    id: str
    jmdict_id: int
    word: str
    reading: str
    romaji: str
    meanings: list[str]
    pos: list[str]
    level: JLPTLevel


def _base_fields(raw: RawOpenJLPTEntry) -> dict[str, Any]:
    return {
        "openjlpt_id": raw.id,
        "jmdict_id": raw.jmdict_id,
        "word": raw.word,
        "reading": raw.reading,
        "romaji": raw.romaji,
        "meanings": raw.meanings,
        "jlpt_level": raw.level,
    }


def _convert_verb_records(raw: RawOpenJLPTEntry) -> list[VocabRecord]:
    """Convert verb POS tags on an OpenJLPT entry into VerbRecord instances."""
    is_transitive = "vt" in raw.pos
    is_intransitive = "vi" in raw.pos
    records: list[VocabRecord] = []
    for verb_class in (p for p in raw.pos if p in VERB_POS):
        is_vs = verb_class == "vs"
        records.append(
            VerbRecord(
                id=f"{raw.id}:verb",
                openjlpt_id=raw.id,
                jmdict_id=raw.jmdict_id,
                word=f"{raw.word}する" if is_vs else raw.word,
                reading=f"{raw.reading}する" if is_vs else raw.reading,
                romaji=f"{raw.romaji}suru" if is_vs else raw.romaji,
                meanings=raw.meanings,
                conj_class=verb_class,
                jlpt_level=raw.level,
                is_transitive=is_transitive,
                is_intransitive=is_intransitive,
            )
        )
    return records


def _convert_non_verb_records(raw: RawOpenJLPTEntry) -> list[VocabRecord]:
    """Convert noun, adjective, and adverb POS tags on an OpenJLPT entry into records."""
    base = _base_fields(raw)
    records: list[VocabRecord] = []

    noun_subtypes: list[NounSubtype] = [
        _NOUN_SUBTYPE_MAP[p] for p in raw.pos if p in _NOUN_SUBTYPE_MAP
    ]
    if noun_subtypes:
        records.append(
            NounRecord(
                id=f"{raw.id}:noun",
                conj_class="n",
                noun_subtypes=noun_subtypes,
                **base,
            )
        )

    for adj_class in (p for p in raw.pos if p in ADJ_POS):
        records.append(AdjectiveRecord(id=f"{raw.id}:adj", conj_class=adj_class, **base))

    for adv_class in (p for p in raw.pos if p in ADV_POS):
        records.append(AdverbRecord(id=f"{raw.id}:adv", conj_class=adv_class, **base))

    return records


def _convert_entry(entry: dict[str, Any]) -> list[VocabRecord]:
    raw = RawOpenJLPTEntry.model_validate(entry)
    return [*_convert_verb_records(raw), *_convert_non_verb_records(raw)]


def normalize_vocab(raw_entries: Iterable[dict[str, Any]]) -> list[VocabRecord]:
    """Convert raw OpenJLPT entries into deduplicated normalized VocabRecords.

    Args:
        raw_entries: Raw OpenJLPT vocabulary JSON dictionaries.

    Returns:
        Deduplicated list of normalized :data:`VocabRecord` instances ordered by
        first appearance.
    """
    seen: set[str] = set()
    records: list[VocabRecord] = []
    for entry in raw_entries:
        for record in _convert_entry(entry):
            if record.id not in seen:
                seen.add(record.id)
                records.append(record)
    return records
