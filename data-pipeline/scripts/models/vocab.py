from pydantic import BaseModel, Field
from typing import Annotated, Literal

# Part-of-speech type as defined in https://github.com/evanclan/OpenJLPT/blob/main/data/json/pos.json

NOUN_TYPES: tuple[str] = tuple([
    "n", "n-pref", "n-suf", "num", "pn"
])

VERB_TYPES: tuple[str] = tuple([
    "v1", "v1-s",
    "v5aru", "v5b", "v5g", "v5k", "v5k-s", "v5m", "v5n", "v5r", "v5r-i", "v5s", "v5t", "v5u", "v5u-s",
    "vk", "vs", "vs-i", "vs-s"
])

ADJ_TYPES: tuple[str] = tuple([
    "adj-i", "adj-ix", "adj-na"
])

ADV_TYPES: tuple[str] = tuple([
    "adv", "adv-to"
])

POS_TYPES: tuple[str] = tuple([
    "adj-i", "adj-ix", "adj-na",
    "adv", "adv-to",
    "aux", "aux-adj","aux-v",
    "conj",
    "ctr",
    "exp",
    "int",
    "n", "n-pref", "n-suf", "num", "pn",
    "pref", "prt", "suf",
    "v1", "v1-s",
    "v5aru", "v5b", "v5g", "v5k", "v5k-s", "v5m", "v5n", "v5r", "v5r-i", "v5s", "v5t", "v5u", "v5u-s",
    "vk", "vs", "vs-i", "vs-s"
])

class BaseVocabRecord(BaseModel):
    """
    General record structure for vocabulary phrases to be saved by LuckyBenkyou.
    Format referenced from https://github.com/evanclan/OpenJLPT#data-format
    """
    id: str
    openjlpt_id: str
    jmdict_id: int
    word: str
    reading: str
    romaji: str
    meanings: list[str]
    role: Literal["Noun", "Verb", "Adjective", "Adverb"]
    # TODO: register: Literal["Casual", "Neutral", "Keigo"] = "Neutral"
    conj_class: Literal[POS_TYPES]
    jlpt_level: Literal["N5", "N4", "N3", "N2", "N1"]

class VerbRecord(BaseVocabRecord):
    """
    General record structure for verbs to be saved by LuckyBenkyou
    """
    role: Literal["Verb"] = "Verb"
    conj_class: Literal[VERB_TYPES]
    is_transitive: bool
    is_intransitive: bool

    @staticmethod
    def filter_pos(pos_list: list[Literal[POS_TYPES]]) -> list[Literal[VERB_TYPES]]:
        return list(filter(lambda x: x in VERB_TYPES, pos_list))

    @classmethod
    def create_from(cls, openjlpt_record: dict, conj_class: Literal[VERB_TYPES]):
        def conditional_append_suru(word: str, is_romaji=False) -> str:
            if conj_class == "vs":
                return word + "suru" if is_romaji else word + "する"
            return word
        base_id = openjlpt_record["id"]
        return cls(
            id=f"{base_id}:verb",
            openjlpt_id=base_id,
            jmdict_id=openjlpt_record["jmdict_id"],
            word=conditional_append_suru(openjlpt_record["word"]),
            reading=conditional_append_suru(openjlpt_record["reading"]),
            romaji=conditional_append_suru(openjlpt_record["romaji"], is_romaji=True),
            meanings=openjlpt_record["meanings"], # .split("; "),
            jlpt_level=openjlpt_record["level"],
            conj_class=conj_class,
            is_transitive=("vt" in openjlpt_record["pos"]),
            is_intransitive=("vi" in openjlpt_record["pos"])
        )

class NounRecord(BaseVocabRecord):
    """
    General record structure for nouns to be saved by LuckyBenkyou
    """
    role: Literal["Noun"] = "Noun"
    noun_subtypes: list[Literal[NOUN_TYPES]]

    @staticmethod
    def filter_pos(pos_list: list[Literal[POS_TYPES]]) -> list[Literal[NOUN_TYPES]]:
        return list(filter(lambda x: x in NOUN_TYPES, pos_list))
    
    @classmethod
    def create_from(cls, openjlpt_record: dict, noun_subtypes: list[Literal[NOUN_TYPES]]):
        base_id = openjlpt_record["id"]
        return cls(
            id=f"{base_id}:noun",
            openjlpt_id=base_id,
            jmdict_id=openjlpt_record["jmdict_id"],
            word=openjlpt_record["word"],
            reading=openjlpt_record["reading"],
            romaji=openjlpt_record["romaji"],
            meanings=openjlpt_record["meanings"], # .split("; "),
            jlpt_level=openjlpt_record["level"],
            conj_class='n',
            noun_subtypes=noun_subtypes
        )

class AdjectiveRecord(BaseVocabRecord):
    """
    General record structure for adjectives to be saved by LuckyBenkyou
    """
    role: Literal["Adjective"] = "Adjective"
    conj_class: Literal[ADJ_TYPES]

    @staticmethod
    def filter_pos(pos_list: list[Literal[POS_TYPES]]) -> list[Literal[ADJ_TYPES]]:
        return list(filter(lambda x: x in ADJ_TYPES, pos_list))

    @classmethod
    def create_from(cls, openjlpt_record: dict, conj_class: Literal[ADJ_TYPES]):
        base_id = openjlpt_record["id"]
        return cls(
            id=f"{base_id}:adj",
            openjlpt_id=base_id,
            jmdict_id=openjlpt_record["jmdict_id"],
            word=openjlpt_record["word"],
            reading=openjlpt_record["reading"],
            romaji=openjlpt_record["romaji"],
            meanings=openjlpt_record["meanings"], # .split("; "),
            jlpt_level=openjlpt_record["level"],
            conj_class=conj_class
        )

class AdverbRecord(BaseVocabRecord):
    """
    General record structure for adjectives to be saved by LuckyBenkyou
    """
    role: Literal["Adverb"] = "Adverb"
    conj_class: Literal[ADV_TYPES]

    @staticmethod
    def filter_pos(pos_list: list[Literal[POS_TYPES]]) -> list[Literal[ADV_TYPES]]:
        return list(filter(lambda x: x in ADV_TYPES, pos_list))

    @classmethod
    def create_from(cls, openjlpt_record: dict, conj_class: Literal[ADV_TYPES]):
        base_id = openjlpt_record["id"]
        return cls(
            id=f"{base_id}:adv",
            openjlpt_id=base_id,
            jmdict_id=openjlpt_record["jmdict_id"],
            word=openjlpt_record["word"],
            reading=openjlpt_record["reading"],
            romaji=openjlpt_record["romaji"],
            meanings=openjlpt_record["meanings"], # .split("; "),
            jlpt_level=openjlpt_record["level"],
            conj_class=conj_class
        )


VocabRecord = Annotated[
    VerbRecord | NounRecord | AdjectiveRecord | AdverbRecord,
    Field(discriminator="role"),
]



