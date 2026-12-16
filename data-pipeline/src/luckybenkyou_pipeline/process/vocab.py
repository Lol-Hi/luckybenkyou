"""Normalize raw OpenJLPT vocabulary records into LuckyBenkyou vocab models."""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any, cast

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
NOUN_POS_SET = frozenset(NOUN_POS)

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


def _convert_entry(entry: dict[str, Any]) -> list[VocabRecord]:
    pos_list: list[str] = list(entry["pos"])
    base_id = str(entry["id"])
    jmdict_id = int(entry["jmdict_id"])
    word = str(entry["word"])
    reading = str(entry["reading"])
    romaji = str(entry["romaji"])
    meanings = [str(m) for m in entry["meanings"]]
    jlpt_level = cast(JLPTLevel, str(entry["level"]))

    results: list[VocabRecord] = []

    for verb_class in (p for p in pos_list if p in VERB_POS):
        is_vs = verb_class == "vs"
        results.append(
            VerbRecord(
                id=f"{base_id}:verb",
                openjlpt_id=base_id,
                jmdict_id=jmdict_id,
                word=f"{word}する" if is_vs else word,
                reading=f"{reading}する" if is_vs else reading,
                romaji=f"{romaji}suru" if is_vs else romaji,
                meanings=meanings,
                conj_class=verb_class,
                jlpt_level=jlpt_level,
                is_transitive="vt" in pos_list,
                is_intransitive="vi" in pos_list,
            )
        )

    noun_subtypes: list[NounSubtype] = [
        cast(NounSubtype, p) for p in pos_list if p in NOUN_POS_SET
    ]
    if noun_subtypes:
        results.append(
            NounRecord(
                id=f"{base_id}:noun",
                openjlpt_id=base_id,
                jmdict_id=jmdict_id,
                word=word,
                reading=reading,
                romaji=romaji,
                meanings=meanings,
                conj_class="n",
                jlpt_level=jlpt_level,
                noun_subtypes=noun_subtypes,
            )
        )

    for adj_class in (p for p in pos_list if p in ADJ_POS):
        results.append(
            AdjectiveRecord(
                id=f"{base_id}:adj",
                openjlpt_id=base_id,
                jmdict_id=jmdict_id,
                word=word,
                reading=reading,
                romaji=romaji,
                meanings=meanings,
                conj_class=adj_class,
                jlpt_level=jlpt_level,
            )
        )

    for adv_class in (p for p in pos_list if p in ADV_POS):
        results.append(
            AdverbRecord(
                id=f"{base_id}:adv",
                openjlpt_id=base_id,
                jmdict_id=jmdict_id,
                word=word,
                reading=reading,
                romaji=romaji,
                meanings=meanings,
                conj_class=adv_class,
                jlpt_level=jlpt_level,
            )
        )

    return results


def normalize_vocab(raw_entries: Iterable[dict[str, Any]]) -> list[VocabRecord]:
    """Convert raw OpenJLPT entries into deduplicated normalized VocabRecords."""
    seen: set[str] = set()
    records: list[VocabRecord] = []
    for entry in raw_entries:
        for record in _convert_entry(entry):
            if record.id not in seen:
                seen.add(record.id)
                records.append(record)
    return records
