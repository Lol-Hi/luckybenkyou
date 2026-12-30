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
    """Shared form/forms XOR and vary fields for inflectable and fixed-lexeme slots."""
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


class CollocationSpec(BaseModel):
    """Verb-argument collocation link declared on a NounSlot."""

    model_config = ConfigDict(extra="forbid")

    slot: str = Field(pattern=r"^[a-z0-9_]+$")
    arg: str = Field(min_length=1)


class NounSlot(_FormSpecMixin):
    """Inflectable noun slot constrained by JMdict noun subtypes."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: Literal["Noun"] = "Noun"
    valid_subtypes: list[NounSubtype] = Field(min_length=1)
    semantic_tags: list[str] | None = Field(default=None, min_length=1)
    collocates_with: CollocationSpec | None = None
    allow_nesting: bool = True
    quiz: list[Literal["form"]] | None = None


class VerbSlot(_FormSpecMixin):
    """Inflectable verb slot constrained by transitivity."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: Literal["Verb"] = "Verb"
    transitivity: Transitivity
    allow_nesting: bool = True
    quiz: list[Literal["form"]] | None = None


class AdjectiveSlot(_FormSpecMixin):
    """Inflectable adjective slot optionally constrained by adjective classes."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: Literal["Adjective"] = "Adjective"
    adj_classes: list[AdjClass] | None = Field(default=None, min_length=1)
    allow_nesting: bool = True
    quiz: list[Literal["form"]] | None = None


class AdverbSlot(_FormSpecMixin):
    """Inflectable adverb slot."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: Literal["Adverb"] = "Adverb"
    allow_nesting: bool = True
    quiz: list[Literal["form"]] | None = None


class ParticleSlot(BaseModel):
    """Fixed particle slot with an explicit surface and optional reading."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: Literal["Particle"] = "Particle"
    surface: str = Field(min_length=1)
    reading: str | None = Field(default=None, min_length=1)
    quiz: list[Literal["particle"]] | None = None


class FixedSurfaceSlot(BaseModel):
    """Non-inflecting fixed surface slot."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: Literal["Fixed"] = "Fixed"
    surface: str = Field(min_length=1)
    reading: str | None = Field(default=None, min_length=1)


class FixedLexemeSlot(_FormSpecMixin):
    """Fixed lexeme slot that inflects according to a referenced or inline lexeme."""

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
    """Resolve the tagged union key for a template slot dict or model instance."""
    if isinstance(value, dict):
        role = value.get("role")
        if role == "Fixed":
            return "FixedLexeme" if "lexeme" in value else "FixedSurface"
        return str(role)
    role = getattr(value, "role", None)
    if role == "Fixed":
        return "FixedLexeme" if hasattr(value, "lexeme") else "FixedSurface"
    return str(role)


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
    """Result declaration that inherits role and features from a head slot."""

    model_config = ConfigDict(extra="forbid")

    follows: str = Field(pattern=r"^[a-z0-9_]+$")


class ExplicitResult(BaseModel):
    """Result declaration with explicit grammatical role, form, and constraints."""

    model_config = ConfigDict(extra="forbid")

    role: InflectableRole
    form: str = Field(min_length=1)
    valid_subtypes: list[NounSubtype] | None = Field(default=None, min_length=1)
    transitivity: Transitivity | None = None
    adj_classes: list[AdjClass] | None = Field(default=None, min_length=1)
    semantic_tags: list[str] | None = Field(default=None, min_length=1)

    @model_validator(mode="after")
    def _validate_semantic_tags_role(self) -> ExplicitResult:
        if self.semantic_tags is not None and self.role != "Noun":
            raise ValueError("ExplicitResult.semantic_tags is only allowed when role == 'Noun'")
        return self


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
