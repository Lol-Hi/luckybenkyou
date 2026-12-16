from __future__ import annotations

import itertools
from typing import Annotated, Literal

from pydantic import BaseModel, Field

from models.vocab import (
    NOUN_TYPES,
    AdjectiveRecord,
    AdverbRecord,
    BaseVocabRecord,
    NounRecord,
    VerbRecord,
)

RoleType = Literal["Noun", "Verb", "Adjective", "Adverb", "Particle"]
Transitivity = Literal["none", "vi", "vt", "any"]


# --- Slot Records ---


class BaseSlotRecord(BaseModel):
    name: str
    id: str
    role: RoleType


class ParticleSlotRecord(BaseSlotRecord):
    role: Literal["Particle"] = "Particle"

    def expand_slot(self) -> list[ParticleSlotRecord]:
        return [self]


class ExpandedFormSlotRecord(BaseSlotRecord):
    form: str
    valid_ids: list[str] = Field(default_factory=list)

    def matches_vocab(self, vocab: BaseVocabRecord) -> bool:
        return False

    def matches_grammar(self, gform: ProcessedGrammarRecord) -> bool:
        return False


class ExpandedNounSlotRecord(ExpandedFormSlotRecord):
    role: Literal["Noun"] = "Noun"
    valid_subtypes: list[Literal[NOUN_TYPES]]

    def matches_vocab(self, vocab: BaseVocabRecord) -> bool:
        return isinstance(vocab, NounRecord) and set(vocab.noun_subtypes) <= set(self.valid_subtypes)

    def matches_grammar(self, gform: ProcessedGrammarRecord) -> bool:
        return isinstance(gform.result, NounResultRecord) and set(gform.result.valid_subtypes) <= set(self.valid_subtypes)


class ExpandedVerbSlotRecord(ExpandedFormSlotRecord):
    role: Literal["Verb"] = "Verb"
    transitivity: Transitivity

    def matches_vocab(self, vocab: BaseVocabRecord) -> bool:
        if not isinstance(vocab, VerbRecord):
            return False
        if self.transitivity == "any":
            return vocab.is_transitive or vocab.is_intransitive
        if self.transitivity == "vt":
            return vocab.is_transitive
        if self.transitivity == "vi":
            return vocab.is_intransitive
        return False

    def matches_grammar(self, gform: ProcessedGrammarRecord) -> bool:
        if not isinstance(gform.result, VerbResultRecord):
            return False
        if self.transitivity == "any":
            return True
        return gform.result.transitivity == self.transitivity


class ExpandedAdjSlotRecord(ExpandedFormSlotRecord):
    role: Literal["Adjective"] = "Adjective"

    def matches_vocab(self, vocab: BaseVocabRecord) -> bool:
        return isinstance(vocab, AdjectiveRecord)

    def matches_grammar(self, gform: ProcessedGrammarRecord) -> bool:
        return isinstance(gform.result, AdjResultRecord)


class ExpandedAdvSlotRecord(ExpandedFormSlotRecord):
    role: Literal["Adverb"] = "Adverb"

    def matches_vocab(self, vocab: BaseVocabRecord) -> bool:
        return isinstance(vocab, AdverbRecord)

    def matches_grammar(self, gform: ProcessedGrammarRecord) -> bool:
        return isinstance(gform.result, AdvResultRecord)


class RawFormSlotRecord(BaseSlotRecord):
    forms: list[str]

    def _expanded_base(self, form: str) -> dict[str, str]:
        return {
            "name": f"{self.name}({form})",
            "id": f"{self.id}_{form}",
            "form": form,
        }


class RawNounSlotRecord(RawFormSlotRecord):
    role: Literal["Noun"] = "Noun"
    valid_subtypes: list[Literal[NOUN_TYPES]]

    def expand_slot(self) -> list[ExpandedNounSlotRecord]:
        return [
            ExpandedNounSlotRecord(**self._expanded_base(form), valid_subtypes=self.valid_subtypes)
            for form in self.forms
        ]


class RawVerbSlotRecord(RawFormSlotRecord):
    role: Literal["Verb"] = "Verb"
    transitivity: Transitivity

    def expand_slot(self) -> list[ExpandedVerbSlotRecord]:
        return [
            ExpandedVerbSlotRecord(**self._expanded_base(form), transitivity=self.transitivity)
            for form in self.forms
        ]


class RawAdjSlotRecord(RawFormSlotRecord):
    role: Literal["Adjective"] = "Adjective"

    def expand_slot(self) -> list[ExpandedAdjSlotRecord]:
        return [
            ExpandedAdjSlotRecord(**self._expanded_base(form))
            for form in self.forms
        ]


class RawAdvSlotRecord(RawFormSlotRecord):
    role: Literal["Adverb"] = "Adverb"

    def expand_slot(self) -> list[ExpandedAdvSlotRecord]:
        return [
            ExpandedAdvSlotRecord(**self._expanded_base(form))
            for form in self.forms
        ]


RawSlot = Annotated[
    RawNounSlotRecord | RawVerbSlotRecord | RawAdjSlotRecord | RawAdvSlotRecord | ParticleSlotRecord,
    Field(discriminator="role"),
]

ExpandedSlot = Annotated[
    ExpandedNounSlotRecord | ExpandedVerbSlotRecord | ExpandedAdjSlotRecord | ExpandedAdvSlotRecord | ParticleSlotRecord,
    Field(discriminator="role"),
]


# --- Result Records ---


class BaseResultRecord(BaseModel):
    role: RoleType
    follows: bool


class ExpandedResultRecord(BaseResultRecord):
    follow_pos: int | None = None
    form: str

    def resolve(self, slots: list[ExpandedSlot]) -> ExpandedResult:
        return self


class NounResultRecord(ExpandedResultRecord):
    role: Literal["Noun"] = "Noun"
    valid_subtypes: list[Literal[NOUN_TYPES]]


class VerbResultRecord(ExpandedResultRecord):
    role: Literal["Verb"] = "Verb"
    transitivity: Transitivity


class AdjResultRecord(ExpandedResultRecord):
    role: Literal["Adjective"] = "Adjective"


class AdvResultRecord(ExpandedResultRecord):
    role: Literal["Adverb"] = "Adverb"


ExpandedResult = Annotated[
    NounResultRecord | VerbResultRecord | AdjResultRecord | AdvResultRecord,
    Field(discriminator="role"),
]


class FollowResultRecord(BaseResultRecord):
    follows: Literal[True] = True
    follow_pos: int

    def resolve(self, slots: list[ExpandedSlot]) -> ExpandedResult:
        follow_slot = slots[self.follow_pos]
        if isinstance(follow_slot, ExpandedNounSlotRecord):
            return NounResultRecord(
                follows=self.follows,
                follow_pos=self.follow_pos,
                form=follow_slot.form,
                valid_subtypes=follow_slot.valid_subtypes,
            )
        if isinstance(follow_slot, ExpandedVerbSlotRecord):
            return VerbResultRecord(
                follows=self.follows,
                follow_pos=self.follow_pos,
                form=follow_slot.form,
                transitivity=follow_slot.transitivity,
            )
        if isinstance(follow_slot, ExpandedAdjSlotRecord):
            return AdjResultRecord(
                follows=self.follows,
                follow_pos=self.follow_pos,
                form=follow_slot.form,
            )
        if isinstance(follow_slot, ExpandedAdvSlotRecord):
            return AdvResultRecord(
                follows=self.follows,
                follow_pos=self.follow_pos,
                form=follow_slot.form,
            )
        raise ValueError(f"Cannot follow slot of role {follow_slot.role!r} at position {self.follow_pos}")


RawResult = FollowResultRecord | ExpandedResult


# --- Top-Level Grammar Records ---


class RawGrammarRecord(BaseModel):
    id: str
    written: str
    slots: list[RawSlot]
    result: RawResult

    def expand_record(self) -> list[ProcessedGrammarRecord]:
        expanded_slots = [slot.expand_slot() for slot in self.slots]
        expanded_templates: list[ProcessedGrammarRecord] = []
        for slot_combi in itertools.product(*expanded_slots):
            slots_list = list(slot_combi)
            expanded_templates.append(
                ProcessedGrammarRecord(
                    id="-".join(s.id for s in slots_list),
                    written="".join(s.name for s in slots_list),
                    slots=slots_list,
                    result=self.result.resolve(slots_list),
                )
            )
        return expanded_templates


class ProcessedGrammarRecord(BaseModel):
    id: str
    written: str
    slots: list[ExpandedSlot]
    result: ExpandedResult
