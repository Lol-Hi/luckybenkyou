"""Build deduplicated nested grammar candidate pools and link expanded slots."""

from __future__ import annotations

from collections.abc import Collection, Mapping
from typing import cast

from luckybenkyou_pipeline.models.filled import (
    ExpandedGrammarForm,
    ExpandedSlot,
    GrammarCandidatePool,
    VocabCandidatePool,
)
from luckybenkyou_pipeline.models.vocab import JLPTLevel
from luckybenkyou_pipeline.process.matching import (
    GrammaticalTraits,
    grammar_pool_id,
    jlpt_at_most,
    matches_constraints,
    traits_from_result,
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
    by_role_bundle: dict[
        tuple[str, str], list[tuple[ExpandedGrammarForm, GrammaticalTraits, str]]
    ] = {}
    for form in forms:
        key = (form.result.role, form.result.bundle_id)
        cand_level = template_levels[form.template_id]
        by_role_bundle.setdefault(key, []).append(
            (form, traits_from_result(form.result), cand_level)
        )

    grammar_pools: dict[str, GrammarCandidatePool] = {}
    match_cache: dict[str, list[str]] = {}
    updated_forms: list[ExpandedGrammarForm] = []

    for form in forms:
        outer_level = template_levels[form.template_id]
        new_slots: list[ExpandedSlot] = []
        for slot in form.slots:
            if no_nesting_slots is not None and (form.template_id, slot.id) in no_nesting_slots:
                new_slots.append(slot.model_copy(update={"grammar_pool_id": None}))
                continue
            if slot.role in ("Noun", "Verb", "Adjective", "Adverb") and slot.bundle_id:
                pool_key = slot.vocab_pool_id
                slot_constraints = (
                    vocab_pools[pool_key].constraints
                    if pool_key and pool_key in vocab_pools
                    else {}
                )
                gp_id = grammar_pool_id(
                    slot.role, slot_constraints, slot.bundle_id, cast(JLPTLevel, outer_level)
                )
                matching = match_cache.get(gp_id)
                if matching is None:
                    matching = sorted(
                        cand.id
                        for cand, cand_traits, cand_level in by_role_bundle.get(
                            (slot.role, slot.bundle_id), []
                        )
                        if jlpt_at_most(cand_level, outer_level)
                        and matches_constraints(
                            cand_traits,
                            slot.role,
                            slot_constraints,
                            tag_closures=tag_closures,
                        )
                    )
                    match_cache[gp_id] = matching
                    if matching:
                        grammar_pools[gp_id] = GrammarCandidatePool(
                            id=gp_id,
                            role=slot.role,
                            constraints=slot_constraints,
                            bundle_id=slot.bundle_id,
                            max_jlpt_level=cast(JLPTLevel, outer_level),
                            form_ids=matching,
                        )
                new_slots.append(
                    slot.model_copy(
                        update={"grammar_pool_id": gp_id if matching else None}
                    )
                )
            else:
                new_slots.append(slot)
        updated_forms.append(form.model_copy(update={"slots": new_slots}))

    return updated_forms, dict(sorted(grammar_pools.items()))
