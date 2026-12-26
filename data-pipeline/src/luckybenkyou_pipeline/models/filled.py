"""Expanded filled grammar output models matching spec/schemas/filled-grammar.schema.json."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from luckybenkyou_pipeline.models.vocab import InflectableRole, JLPTLevel

SlotRole = Literal["Noun", "Verb", "Adjective", "Adverb", "Particle", "Fixed"]
QuizType = Literal["particle", "form"]


class FeatureBundle(BaseModel):
    """Canonical feature bundle for an inflected slot or result."""

    model_config = ConfigDict(extra="forbid")

    shape: str = Field(min_length=1)
    tense: Literal["nonpast", "past"] | None = None
    polarity: Literal["aff", "neg"] | None = None
    politeness: Literal["plain", "polite"] | None = None
    voice: Literal["active", "passive", "causative", "causative_passive", "potential"] | None = None
    desire: Literal["none", "tai"] | None = None


class CandidatePool(BaseModel):
    """Deduplicated pool of vocab IDs matching a role and constraint set."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1)
    role: InflectableRole
    constraints: dict[str, Any]
    vocab_ids: list[str]


class VocabCandidatePool(BaseModel):
    """Deduplicated pool of vocab IDs matching a role and constraint set."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1)
    role: InflectableRole
    constraints: dict[str, Any]
    vocab_ids: list[str]


class GrammarCandidatePool(BaseModel):
    """Deduplicated pool of nested grammar form IDs matching role, constraints, bundle, and JLPT."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1)
    role: InflectableRole
    constraints: dict[str, Any]
    bundle_id: str = Field(min_length=1)
    max_jlpt_level: JLPTLevel
    form_ids: list[str]


class TemplateMetadata(BaseModel):
    """Metadata preserved for each raw grammar template."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9-]+$")
    written: str = Field(min_length=1)
    jlpt_level: JLPTLevel
    topics: list[str] = Field(min_length=1)
    description: str = Field(min_length=1)


class InlineLexeme(BaseModel):
    """Inline lexeme definition for a Fixed slot when not referencing vocab."""

    model_config = ConfigDict(extra="forbid")

    word: str = Field(min_length=1)
    reading: str = Field(min_length=1)
    conj_class: str = Field(min_length=1)
    role: InflectableRole


class ExpandedSlot(BaseModel):
    """Single expanded slot inside an ExpandedGrammarForm.

    Attributes:
        id: Slot identifier within the form.
        role: Grammatical role of the slot.
        pool: Candidate pool ID for inflectable slots.
        surface: Fixed surface text for ``Particle`` or ``Fixed`` surface slots.
        reading: Kana reading for ``Particle`` or ``Fixed`` surface slots.
        lexeme_id: Referenced vocab ID for ``Fixed`` lexeme slots found in vocab.
        lexeme: Inline lexeme metadata when not referencing a vocab record.
        features: Canonical feature bundle for inflectable or fixed-lexeme slots.
        bundle_id: Dot-separated canonical feature bundle identifier.
        alias: Matching alias expression from ``spec/forms.yaml``, if any.
        quiz: Quiz types enabled for this slot.
        excluded_distractors: Particle surfaces from sibling forms to exclude.
        grammar_candidates: Nested form IDs valid to fill this slot.
    """

    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9_]+$")
    role: SlotRole
    pool: str | None = Field(default=None, min_length=1)
    vocab_pool_id: str | None = Field(default=None, min_length=1)
    grammar_pool_id: str | None = Field(default=None, min_length=1)
    surface: str | None = Field(default=None, min_length=1)
    reading: str | None = Field(default=None, min_length=1)
    lexeme_id: str | None = Field(default=None, min_length=1)
    lexeme: InlineLexeme | None = None
    features: FeatureBundle | None = None
    bundle_id: str | None = Field(default=None, min_length=1)
    alias: str | None = Field(default=None, min_length=1)
    quiz: list[QuizType] = Field(default_factory=list)
    excluded_distractors: list[str] | None = None
    grammar_candidates: list[str] | None = None


class ExpandedResult(BaseModel):
    """Grammatical result of an expanded grammar form.

    Attributes:
        role: Resulting inflectable role of the whole grammar form.
        head: Slot ID followed when declared via ``FollowResult``, else ``None``.
        features: Resulting canonical feature bundle.
        bundle_id: Dot-separated canonical bundle identifier for ``features``.
        constraints: Optional role-specific constraints propagated from the head or result.
    """

    model_config = ConfigDict(extra="forbid")

    role: InflectableRole
    head: str | None = Field(default=None, pattern=r"^[a-z0-9_]+$")
    features: FeatureBundle
    bundle_id: str = Field(min_length=1)
    constraints: dict[str, Any] | None = None


class ExpandedGrammarForm(BaseModel):
    """Single expanded form variant of a GrammarTemplate."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9-]+#[a-z0-9_=|.-]+$")
    template_id: str = Field(pattern=r"^[a-z0-9-]+$")
    written: str = Field(min_length=1)
    slots: list[ExpandedSlot] = Field(min_length=1)
    result: ExpandedResult


class FilledGrammarOutput(BaseModel):
    """Top-level output document conforming to filled-grammar.schema.json."""

    model_config = ConfigDict(extra="forbid")

    spec_version: str = Field(min_length=1)
    pools: dict[str, CandidatePool]
    vocab_pools: dict[str, VocabCandidatePool] | None = None
    grammar_pools: dict[str, GrammarCandidatePool] | None = None
    templates: list[TemplateMetadata]
    forms: list[ExpandedGrammarForm]
