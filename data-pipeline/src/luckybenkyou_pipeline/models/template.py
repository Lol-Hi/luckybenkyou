"""Hand-authored grammar template models matching spec/schemas/grammar-template.schema.json."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Discriminator, Field, Tag, model_validator

from luckybenkyou_pipeline.models.vocab import InflectableRole, JLPTLevel, NounSubtype

Transitivity = Literal["vt", "vi", "any"]
AdjClass = Literal["adj-i", "adj-ix", "adj-na"]
VaryFeature = Literal["tense", "polarity", "politeness", "voice", "desire"]
VarySpec = list[VaryFeature] | dict[str, list[str]]


class InlineLexemeSpec(BaseModel):
    """Inline lexeme specification on a Fixed slot."""

    model_config = ConfigDict(extra="forbid")

    word: str = Field(min_length=1)
    reading: str = Field(min_length=1)
    conj_class: str = Field(min_length=1)
    role: InflectableRole


class _FormSpecMixin(BaseModel):
    form: str | None = Field(default=None, min_length=1)
    forms: list[str] | None = Field(default=None, min_length=1)
    vary: VarySpec | None = None

    @model_validator(mode="after")
    def _validate_form_xor(self) -> _FormSpecMixin:
        has_form = self.form is not None
        has_forms = self.forms is not None
        if has_form == has_forms:
            raise ValueError("Slot must specify exactly one of 'form' or 'forms'")
        return self


class NounSlot(_FormSpecMixin):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: Literal["Noun"] = "Noun"
    valid_subtypes: list[NounSubtype] = Field(min_length=1)
    quiz: list[Literal["form"]] | None = None


class VerbSlot(_FormSpecMixin):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: Literal["Verb"] = "Verb"
    transitivity: Transitivity
    quiz: list[Literal["form"]] | None = None


class AdjectiveSlot(_FormSpecMixin):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: Literal["Adjective"] = "Adjective"
    adj_classes: list[AdjClass] | None = Field(default=None, min_length=1)
    quiz: list[Literal["form"]] | None = None


class AdverbSlot(_FormSpecMixin):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: Literal["Adverb"] = "Adverb"
    quiz: list[Literal["form"]] | None = None


class ParticleSlot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: Literal["Particle"] = "Particle"
    surface: str = Field(min_length=1)
    reading: str | None = Field(default=None, min_length=1)
    quiz: list[Literal["particle"]] | None = None


class FixedSurfaceSlot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: Literal["Fixed"] = "Fixed"
    surface: str = Field(min_length=1)
    reading: str | None = Field(default=None, min_length=1)


class FixedLexemeSlot(_FormSpecMixin):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: Literal["Fixed"] = "Fixed"
    lexeme: str | InlineLexemeSpec
    quiz: list[Literal["form"]] | None = None

    @model_validator(mode="after")
    def _validate_lexeme_str(self) -> FixedLexemeSlot:
        if isinstance(self.lexeme, str):
            parts = self.lexeme.split(":")
            if len(parts) != 2 or not parts[0] or not parts[1]:
                raise ValueError("String lexeme reference must have format '<word>:<conj_class>'")
        return self


def _slot_discriminator(value: Any) -> str:
    if isinstance(value, dict):
        role = value.get("role")
        if role == "Fixed":
            return "FixedLexeme" if "lexeme" in value else "FixedSurface"
        return str(role)
    role = getattr(value, "role", None)
    if role == "Fixed":
        return "FixedLexeme" if hasattr(value, "lexeme") else "FixedSurface"
    return str(role)


FixedSlot = FixedSurfaceSlot | FixedLexemeSlot
TemplateSlot = Annotated[
    Annotated[NounSlot, Tag("Noun")]
    | Annotated[VerbSlot, Tag("Verb")]
    | Annotated[AdjectiveSlot, Tag("Adjective")]
    | Annotated[AdverbSlot, Tag("Adverb")]
    | Annotated[ParticleSlot, Tag("Particle")]
    | Annotated[FixedSurfaceSlot, Tag("FixedSurface")]
    | Annotated[FixedLexemeSlot, Tag("FixedLexeme")],
    Field(discriminator=Discriminator(_slot_discriminator)),
]


class FollowResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    follows: str = Field(pattern=r"^[a-z0-9_]+$")


class ExplicitResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: InflectableRole
    form: str = Field(min_length=1)
    valid_subtypes: list[NounSubtype] | None = Field(default=None, min_length=1)
    transitivity: Transitivity | None = None
    adj_classes: list[AdjClass] | None = Field(default=None, min_length=1)


class GrammarTemplate(BaseModel):
    """Top-level hand-authored grammar template."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9-]+$")
    written: str = Field(min_length=1)
    jlpt_level: JLPTLevel
    topics: list[str] = Field(min_length=1)
    description: str = Field(min_length=1)
    slots: list[TemplateSlot] = Field(min_length=1)
    result: FollowResult | ExplicitResult
