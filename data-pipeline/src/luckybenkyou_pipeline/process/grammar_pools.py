"""Build deduplicated nested grammar candidate pools and link expanded slots."""

from __future__ import annotations

from collections.abc import Collection, Mapping, Sequence
from typing import Any, cast

from luckybenkyou_pipeline.models.filled import (
    ExpandedGrammarForm,
    ExpandedSlot,
    GrammarCandidatePool,
    VocabCandidatePool,
)
from luckybenkyou_pipeline.models.vocab import InflectableRole, JLPTLevel
from luckybenkyou_pipeline.process.matching import (
    GrammaticalTraits,
    grammar_pool_id,
    jlpt_at_most,
    matches_constraints,
    traits_from_result,
)


def index_forms_by_role_bundle(
    forms: Sequence[ExpandedGrammarForm],
    template_levels: Mapping[str, str],
) -> dict[tuple[str, str], list[tuple[ExpandedGrammarForm, GrammaticalTraits, str]]]:
    """Group expanded forms with their result traits and JLPT level by ``(role, bundle_id)``."""
    by_role_bundle: dict[
        tuple[str, str], list[tuple[ExpandedGrammarForm, GrammaticalTraits, str]]
    ] = {}
    for form in forms:
        key = (form.result.role, form.result.bundle_id)
        cand_level = template_levels[form.template_id]
        by_role_bundle.setdefault(key, []).append(
            (form, traits_from_result(form.result), cand_level)
        )
    return by_role_bundle


def build_grammar_pool_for_constraints(
    *,
    role: InflectableRole,
    slot_constraints: Mapping[str, Any],
    bundle_id: str,
    outer_level: JLPTLevel,
    by_role_bundle: Mapping[
        tuple[str, str], Sequence[tuple[ExpandedGrammarForm, GrammaticalTraits, str]]
    ],
    tag_closures: Mapping[str, frozenset[str]] | None = None,
    required_tag_groups: Sequence[frozenset[str]] | None = None,
) -> GrammarCandidatePool | None:
    """Build a :class:`GrammarCandidatePool` for one slot's constraints, or ``None`` if empty."""
    matching = sorted(
        cand.id
        for cand, cand_traits, cand_level in by_role_bundle.get((role, bundle_id), ())
        if jlpt_at_most(cand_level, outer_level)
        and matches_constraints(
            cand_traits,
            role,
            slot_constraints,
            tag_closures=tag_closures,
            required_tag_groups=required_tag_groups,
        )
    )
    if not matching:
        return None
    gp_id = grammar_pool_id(role, slot_constraints, bundle_id, outer_level)
    return GrammarCandidatePool(
        id=gp_id,
        role=role,
        constraints=dict(slot_constraints),
        bundle_id=bundle_id,
        max_jlpt_level=outer_level,
        form_ids=matching,
    )


def populate_grammar_pools(
    forms: list[ExpandedGrammarForm],
    vocab_pools: dict[str, VocabCandidatePool],
    template_levels: Mapping[str, str],
    tag_closures: Mapping[str, frozenset[str]] | None = None,
    no_nesting_slots: Collection[tuple[str, str]] | None = None,
) -> tuple[list[ExpandedGrammarForm], dict[str, GrammarCandidatePool]]:
    """Build deduplicated grammar candidate pools and link inflectable slots.

    Args:
        forms: Expanded grammar forms prior to nested candidate linking.
        vocab_pools: Vocabulary candidate pools keyed by ``vocab_pool_id``.
        template_levels: Mapping from ``template_id`` to JLPT level.
        tag_closures: Optional semantic implication closures for ``all_of``
            nested result matching.
        no_nesting_slots: Optional ``(template_id, slot_id)`` pairs where
            ``allow_nesting`` is disabled; those slots receive ``grammar_pool_id=None``
            before any pool is created.

    Returns:
        Tuple of ``(updated_forms, grammar_pools)`` where each eligible inflectable
        slot receives ``grammar_pool_id`` (``None`` when disallowed or zero forms
        match), and ``grammar_pools`` contains all non-empty pools.
    """
    by_role_bundle = index_forms_by_role_bundle(forms, template_levels)

    grammar_pools: dict[str, GrammarCandidatePool] = {}
    match_cache: dict[str, GrammarCandidatePool | None] = {}
    updated_forms: list[ExpandedGrammarForm] = []

    for form in forms:
        outer_level = cast(JLPTLevel, template_levels[form.template_id])
        new_slots: list[ExpandedSlot] = []
        for slot in form.slots:
            if no_nesting_slots is not None and (form.template_id, slot.id) in no_nesting_slots:
                new_slots.append(slot.model_copy(update={"grammar_pool_id": None}))
                continue
            if (
                slot.role in ("Noun", "Verb", "Adjective", "Adverb")
                and slot.bundle_id
                and slot.vocab_pool_id is not None
            ):
                slot_constraints = (
                    vocab_pools[slot.vocab_pool_id].constraints
                    if slot.vocab_pool_id in vocab_pools
                    else {}
                )
                gp_id = grammar_pool_id(slot.role, slot_constraints, slot.bundle_id, outer_level)
                if gp_id not in match_cache:
                    pool = build_grammar_pool_for_constraints(
                        role=slot.role,
                        slot_constraints=slot_constraints,
                        bundle_id=slot.bundle_id,
                        outer_level=outer_level,
                        by_role_bundle=by_role_bundle,
                        tag_closures=tag_closures,
                    )
                    match_cache[gp_id] = pool
                    if pool is not None:
                        grammar_pools[gp_id] = pool
                cached_pool = match_cache[gp_id]
                new_slots.append(
                    slot.model_copy(
                        update={"grammar_pool_id": gp_id if cached_pool is not None else None}
                    )
                )
            else:
                new_slots.append(slot)
        updated_forms.append(form.model_copy(update={"slots": new_slots}))

    return updated_forms, dict(sorted(grammar_pools.items()))
