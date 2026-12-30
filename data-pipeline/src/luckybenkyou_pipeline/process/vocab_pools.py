"""Build deduplicated vocab candidate pools from templates and normalized vocab."""

from __future__ import annotations

from luckybenkyou_pipeline.models.filled import VocabCandidatePool
from luckybenkyou_pipeline.models.template import (
    AdjectiveSlot,
    AdverbSlot,
    GrammarTemplate,
    NounSlot,
    VerbSlot,
)
from luckybenkyou_pipeline.models.vocab import VocabRecord
from luckybenkyou_pipeline.process.expand import VocabPoolSpec, vocab_pool_spec_for_slot
from luckybenkyou_pipeline.process.matching import matches_constraints, traits_from_vocab


def build_vocab_pools(
    templates: list[GrammarTemplate],
    vocab: list[VocabRecord],
) -> dict[str, VocabCandidatePool]:
    """Deduplicate vocab candidate pools across templates and populate matching vocab_ids.

    Args:
        templates: Validated grammar templates.
        vocab: Normalized vocabulary records.

    Returns:
        Mapping from canonical ``vocab_pool_id`` to populated :class:`VocabCandidatePool`.
    """
    pool_specs: dict[str, VocabPoolSpec] = {}
    for tmpl in templates:
        for slot in tmpl.slots:
            if isinstance(slot, NounSlot) and slot.collocates_with is not None:
                continue
            if isinstance(slot, (NounSlot, VerbSlot, AdjectiveSlot, AdverbSlot)):
                spec = vocab_pool_spec_for_slot(slot)
                pool_specs.setdefault(spec.vocab_pool_id, spec)

    vocab_traits = [(v.id, traits_from_vocab(v)) for v in vocab]
    vocab_pools: dict[str, VocabCandidatePool] = {}
    for vpool_id, spec in pool_specs.items():
        matching_ids = sorted(
            vid
            for vid, traits in vocab_traits
            if matches_constraints(traits, spec.role, spec.constraints)
        )
        if "semantic_tags" in spec.constraints and not matching_ids:
            raise ValueError(
                f"Semantic vocab pool {vpool_id!r} matched 0 vocabulary records"
            )
        vocab_pools[vpool_id] = VocabCandidatePool(
            id=vpool_id,
            role=spec.role,
            constraints=spec.constraints,
            vocab_ids=matching_ids,
        )
    return vocab_pools
