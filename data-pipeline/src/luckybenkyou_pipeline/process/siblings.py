"""Detect sibling grammar forms differing only in a Particle slot."""

from __future__ import annotations

import json
from collections import defaultdict

from luckybenkyou_pipeline.models.filled import ExpandedGrammarForm, ExpandedSlot


def _slot_signature(slot: ExpandedSlot) -> tuple[object, ...]:
    """Return a hashable structural key for comparing non-target slots across forms."""
    lex_json = (
        json.dumps(slot.lexeme.model_dump(), sort_keys=True, ensure_ascii=False)
        if slot.lexeme is not None
        else None
    )
    colloc_json = (
        json.dumps(slot.collocations.model_dump(), sort_keys=True, ensure_ascii=False)
        if slot.collocations is not None
        else None
    )
    return (
        slot.role,
        slot.vocab_pool_id,
        colloc_json,
        slot.surface,
        slot.reading,
        slot.lexeme_id,
        lex_json,
        slot.bundle_id,
    )


def populate_excluded_distractors(
    forms: list[ExpandedGrammarForm],
) -> list[ExpandedGrammarForm]:
    """Populate excluded_distractors on Particle slots from sibling forms.

    Args:
        forms: Expanded grammar forms.

    Returns:
        Updated list of forms where each ``Particle`` slot lists sorted surfaces
        of sibling forms that differ only at that particle position.
    """
    buckets: dict[tuple[int, int, tuple[tuple[object, ...], ...]], set[str]] = defaultdict(set)
    signatures: dict[tuple[str, int], tuple[int, int, tuple[tuple[object, ...], ...]]] = {}

    for form in forms:
        n_slots = len(form.slots)
        for pos, slot in enumerate(form.slots):
            if slot.role == "Particle" and slot.surface is not None:
                context = tuple(
                    _slot_signature(other) for j, other in enumerate(form.slots) if j != pos
                )
                sig = (n_slots, pos, context)
                buckets[sig].add(slot.surface)
                signatures[(form.id, pos)] = sig

    updated: list[ExpandedGrammarForm] = []
    for form in forms:
        new_slots: list[ExpandedSlot] = []
        for pos, slot in enumerate(form.slots):
            if slot.role == "Particle" and slot.surface is not None:
                sig = signatures[(form.id, pos)]
                others = sorted(s for s in buckets[sig] if s != slot.surface)
                new_slots.append(slot.model_copy(update={"excluded_distractors": others}))
            else:
                new_slots.append(slot)
        updated.append(form.model_copy(update={"slots": new_slots}))
    return updated
