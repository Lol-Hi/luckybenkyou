"""Normalized vocabulary models."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

JLPTLevel = Literal["N5", "N4", "N3", "N2", "N1"]
InflectableRole = Literal["Noun", "Verb", "Adjective", "Adverb"]
NounSubtype = Literal["n", "n-pref", "n-suf", "num", "pn"]


class BaseVocabRecord(BaseModel):
    """Base fields shared by all normalized LuckyBenkyou vocab entries."""

    model_config = ConfigDict(extra="forbid")

    id: str
    openjlpt_id: str
    jmdict_id: int
    word: str
    reading: str
    romaji: str
    meanings: list[str]
    conj_class: str
    jlpt_level: JLPTLevel


class VerbRecord(BaseVocabRecord):
    """Normalized verb entry with transitivity flags."""

    role: Literal["Verb"] = "Verb"
    is_transitive: bool
    is_intransitive: bool


class NounRecord(BaseVocabRecord):
    """Normalized noun entry with JMdict noun subtypes."""

    role: Literal["Noun"] = "Noun"
    conj_class: str = "n"
    noun_subtypes: list[NounSubtype]
    semantic_tags: list[str] = Field(default_factory=list)


class AdjectiveRecord(BaseVocabRecord):
    """Normalized adjective entry."""

    role: Literal["Adjective"] = "Adjective"


class AdverbRecord(BaseVocabRecord):
    """Normalized adverb entry."""

    role: Literal["Adverb"] = "Adverb"


VocabRecord = Annotated[
    VerbRecord | NounRecord | AdjectiveRecord | AdverbRecord,
    Field(discriminator="role"),
]
