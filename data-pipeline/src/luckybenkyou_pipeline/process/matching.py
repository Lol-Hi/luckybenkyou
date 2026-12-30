"""Shared part-of-speech trait model, constraint matcher, and canonical pool ID builder."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any, Literal

from luckybenkyou_pipeline.models.filled import ExpandedResult
from luckybenkyou_pipeline.models.vocab import (
    AdjectiveRecord,
    InflectableRole,
    JLPTLevel,
    NounRecord,
    VerbRecord,
    VocabRecord,
)

JLPT_RANK: dict[str, int] = {"N5": 1, "N4": 2, "N3": 3, "N2": 4, "N1": 5}

_ROLE_KEY_PREFIX: dict[InflectableRole, str] = {
    "Noun": "noun",
    "Verb": "verb",
    "Adjective": "adj",
    "Adverb": "adv",
}

_PRIMARY_CONSTRAINT_KEY: dict[InflectableRole, str] = {
    "Noun": "valid_subtypes",
    "Verb": "transitivity",
    "Adjective": "adj_classes",
}


@dataclass(frozen=True)
class GrammaticalTraits:
    """Normalized grammatical traits extracted from a vocab record or expanded form result.

    Attributes:
        role: Target inflectable grammatical role.
        noun_subtypes: Noun subtypes (e.g. ``n``, ``pn``).
        semantic_tags: Semantic tags (closed on vocab, raw on expanded results).
        transitivities: Verb transitivity tags (``vt``, ``vi``).
        adj_classes: Adjective conjugation classes (e.g. ``adj-i``, ``adj-na``).
        match_mode: ``any_of`` for vocabulary records (existential overlap) or
            ``all_of`` for expanded grammar results (all result traits must be allowed).
    """

    role: InflectableRole
    noun_subtypes: frozenset[str] = frozenset()
    semantic_tags: frozenset[str] = frozenset()
    transitivities: frozenset[str] = frozenset()
    adj_classes: frozenset[str] = frozenset()
    match_mode: Literal["any_of", "all_of"] = "any_of"


def jlpt_at_most(candidate_level: str, max_level: str) -> bool:
    """Return whether ``candidate_level`` is at or easier than ``max_level`` (N5 <= ... <= N1).

    Args:
        candidate_level: JLPT level of the candidate template or form.
        max_level: Maximum allowed JLPT level of the outer template.

    Returns:
        ``True`` when ``candidate_level <= max_level`` in JLPT progression order.
    """
    return JLPT_RANK[candidate_level] <= JLPT_RANK[max_level]


def traits_from_vocab(vocab: VocabRecord) -> GrammaticalTraits:
    """Normalize a vocabulary record into :class:`GrammaticalTraits` using ``any_of`` matching.

    Args:
        vocab: Normalized vocabulary record.

    Returns:
        Normalized :class:`GrammaticalTraits` for pool filtering.
    """
    if isinstance(vocab, NounRecord):
        return GrammaticalTraits(
            role="Noun",
            noun_subtypes=frozenset(vocab.noun_subtypes),
            semantic_tags=frozenset(vocab.semantic_tags),
            match_mode="any_of",
        )
    if isinstance(vocab, VerbRecord):
        tags = [
            t
            for t, flag in (("vt", vocab.is_transitive), ("vi", vocab.is_intransitive))
            if flag
        ]
        return GrammaticalTraits(
            role="Verb",
            transitivities=frozenset(tags),
            match_mode="any_of",
        )
    if isinstance(vocab, AdjectiveRecord):
        return GrammaticalTraits(
            role="Adjective",
            adj_classes=frozenset({vocab.conj_class}),
            match_mode="any_of",
        )
    return GrammaticalTraits(role="Adverb", match_mode="any_of")


def traits_from_result(result: ExpandedResult) -> GrammaticalTraits:
    """Normalize an expanded form result into :class:`GrammaticalTraits` using ``all_of`` matching.

    Args:
        result: Resolved output metadata of an expanded grammar form.

    Returns:
        Normalized :class:`GrammaticalTraits` for nested grammar pool filtering.
    """
    constraints = result.constraints or {}
    if result.role == "Noun":
        raw_subtypes = constraints.get("valid_subtypes")
        subtypes = frozenset(raw_subtypes) if raw_subtypes is not None else frozenset({"n"})
        raw_sem = constraints.get("semantic_tags")
        sem_tags = frozenset(raw_sem) if raw_sem is not None else frozenset()
        return GrammaticalTraits(
            role="Noun",
            noun_subtypes=subtypes,
            semantic_tags=sem_tags,
            match_mode="all_of",
        )

    if result.role == "Verb":
        tr = constraints.get("transitivity")
        if tr in ("vt", "vi"):
            transitivities = frozenset({tr})
        elif tr == "any":
            transitivities = frozenset({"vt", "vi"})
        else:
            transitivities = frozenset()
        return GrammaticalTraits(role="Verb", transitivities=transitivities, match_mode="all_of")

    if result.role == "Adjective":
        raw_adj = constraints.get("adj_classes")
        adj_classes = frozenset(raw_adj) if raw_adj else frozenset()
        return GrammaticalTraits(role="Adjective", adj_classes=adj_classes, match_mode="all_of")

    return GrammaticalTraits(role="Adverb", match_mode="all_of")


def _matches_trait_set(
    actual: frozenset[str],
    allowed: frozenset[str],
    mode: Literal["any_of", "all_of"],
) -> bool:
    """Evaluate existential overlap (any_of) or non-empty subset inclusion (all_of)."""
    if mode == "any_of":
        return bool(actual & allowed)
    return bool(actual) and actual <= allowed


def _matches_semantic_group(
    traits: GrammaticalTraits,
    allowed_sem_set: frozenset[str],
    tag_closures: Mapping[str, frozenset[str]] | None,
) -> bool:
    if traits.match_mode == "any_of":
        return bool(traits.semantic_tags & allowed_sem_set)
    if not traits.semantic_tags:
        return False
    return all(
        bool(
            (tag_closures.get(tag, frozenset({tag})) if tag_closures else frozenset({tag}))
            & allowed_sem_set
        )
        for tag in traits.semantic_tags
    )


def matches_constraints(
    traits: GrammaticalTraits,
    role: InflectableRole,
    constraints: Mapping[str, Any],
    *,
    tag_closures: Mapping[str, frozenset[str]] | None = None,
    required_tag_groups: Sequence[frozenset[str]] | None = None,
) -> bool:
    """Return whether normalized ``traits`` satisfy a slot's ``role`` and ``constraints``.

    Args:
        traits: Normalized grammatical traits of a vocab item or candidate form.
        role: Required grammatical role of the target slot.
        constraints: Slot constraint dictionary (``valid_subtypes``, ``semantic_tags``,
            ``transitivity``, ``adj_classes``).
        tag_closures: Optional transitive closure map used for ``all_of`` semantic
            entailment on nested grammar results.
        required_tag_groups: Optional conjunctive sequence of disjunctive semantic tag
            sets used when intersecting orthogonal slot and verb collocation tags.

    Returns:
        ``True`` if ``traits`` satisfy ``role`` and all active constraints.
    """
    if traits.role != role:
        return False

    if role == "Noun":
        allowed_subtypes = constraints.get("valid_subtypes")
        if allowed_subtypes is not None and not _matches_trait_set(
            traits.noun_subtypes, frozenset(allowed_subtypes), traits.match_mode
        ):
            return False

        if required_tag_groups is not None:
            return all(
                _matches_semantic_group(traits, group, tag_closures)
                for group in required_tag_groups
            )

        allowed_sem = constraints.get("semantic_tags")
        if allowed_sem is not None:
            return _matches_semantic_group(traits, frozenset(allowed_sem), tag_closures)
        return True

    if role == "Verb":
        slot_tr = constraints.get("transitivity", "any")
        if slot_tr == "any":
            return True
        allowed_tr = frozenset({slot_tr}) if slot_tr in ("vt", "vi") else frozenset()
        return _matches_trait_set(traits.transitivities, allowed_tr, traits.match_mode)

    if role == "Adjective":
        slot_adj = constraints.get("adj_classes")
        if not slot_adj:
            return True
        return _matches_trait_set(traits.adj_classes, frozenset(slot_adj), traits.match_mode)

    return True


def _format_extra_constraint_value(value: Any) -> str:
    if isinstance(value, (list, tuple, set, frozenset)):
        return "|".join(sorted(str(item) for item in value))
    return str(value)


def format_constraint_key(role: InflectableRole, constraints: Mapping[str, Any]) -> str:
    """Format a deterministic, extensible pool key prefix for ``role`` and ``constraints``.

    Args:
        role: Inflectable grammatical role.
        constraints: Constraint dictionary for the slot or pool.

    Returns:
        Canonical key string such as ``noun[n|pn]``, ``verb[vt]``, or ``adj[any]``.
    """
    prefix = _ROLE_KEY_PREFIX[role]
    primary_key = _PRIMARY_CONSTRAINT_KEY.get(role)

    if role == "Noun":
        subtypes = constraints.get("valid_subtypes")
        primary_val = "|".join(sorted(subtypes)) if subtypes else "any"
    elif role == "Verb":
        primary_val = str(constraints.get("transitivity", "any"))
    elif role == "Adjective":
        adj_classes = constraints.get("adj_classes")
        primary_val = "|".join(sorted(adj_classes)) if adj_classes else "any"
    else:
        primary_val = "any"

    parts = [primary_val]
    for key in sorted(constraints):
        if key == primary_key:
            continue
        parts.append(f"{key}={_format_extra_constraint_value(constraints[key])}")

    return f"{prefix}[{','.join(parts)}]"


def vocab_pool_id(role: InflectableRole, constraints: Mapping[str, Any]) -> str:
    """Build the canonical vocab candidate pool ID for a slot's role and constraints."""
    return format_constraint_key(role, constraints)


def grammar_pool_id(
    role: InflectableRole,
    constraints: Mapping[str, Any],
    bundle_id: str,
    max_jlpt_level: JLPTLevel,
) -> str:
    """Build the canonical grammar candidate pool ID for a slot's matching key.

    Args:
        role: Slot inflectable role.
        constraints: Slot constraint dictionary.
        bundle_id: Target feature bundle identifier.
        max_jlpt_level: Maximum allowed JLPT level of nested candidates.

    Returns:
        Canonical grammar pool ID formatted as ``<constraint_key>@<bundle_id>@<max_jlpt_level>``.
    """
    return f"{format_constraint_key(role, constraints)}@{bundle_id}@{max_jlpt_level}"
