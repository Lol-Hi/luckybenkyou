"""Compute feature-aware nested grammar_candidates for expanded slots."""

from __future__ import annotations

from typing import Any

from luckybenkyou_pipeline.models.filled import (
    CandidatePool,
    ExpandedGrammarForm,
    ExpandedSlot,
)


def _constraints_match(
    role: str,
    slot_constraints: dict[str, Any],
    result_constraints: dict[str, Any] | None,
) -> bool:
    """Check whether a candidate form's result constraints satisfy a slot's pool constraints."""
    if role == "Noun":
        allowed = set(slot_constraints.get("valid_subtypes", []))
        if not result_constraints or "valid_subtypes" not in result_constraints:
            return "n" in allowed
        return set(result_constraints["valid_subtypes"]) <= allowed

    if role == "Verb":
        slot_tr = slot_constraints.get("transitivity", "any")
        if slot_tr == "any":
            return True
        res_tr = (result_constraints or {}).get("transitivity")
        return res_tr == slot_tr

    if role == "Adjective":
        slot_adj = slot_constraints.get("adj_classes")
        if not slot_adj:
            return True
        res_adj = (result_constraints or {}).get("adj_classes")
        if not res_adj:
            return False
        return set(res_adj) <= set(slot_adj)

    return True


def populate_grammar_candidates(
    forms: list[ExpandedGrammarForm],
    pools: dict[str, CandidatePool],
) -> list[ExpandedGrammarForm]:
    """Populate grammar_candidates matching role, constraints, and bundle_id.

    Args:
        forms: Expanded grammar forms prior to candidate linking.
        pools: Candidate pools keyed by ``pool_id``.

    Returns:
        Updated list of forms with sorted ``grammar_candidates`` IDs on each
        inflectable slot.
    """
    by_role_bundle: dict[tuple[str, str], list[ExpandedGrammarForm]] = {}
    for form in forms:
        key = (form.result.role, form.result.bundle_id)
        by_role_bundle.setdefault(key, []).append(form)

    updated_forms: list[ExpandedGrammarForm] = []
    for form in forms:
        new_slots: list[ExpandedSlot] = []
        for slot in form.slots:
            if slot.role in ("Noun", "Verb", "Adjective", "Adverb") and slot.bundle_id:
                slot_constraints = (
                    pools[slot.pool].constraints if slot.pool and slot.pool in pools else {}
                )
                matching = sorted(
                    cand.id
                    for cand in by_role_bundle.get((slot.role, slot.bundle_id), [])
                    if _constraints_match(slot.role, slot_constraints, cand.result.constraints)
                )
                new_slots.append(slot.model_copy(update={"grammar_candidates": matching}))
            else:
                new_slots.append(slot)
        updated_forms.append(form.model_copy(update={"slots": new_slots}))
    return updated_forms
