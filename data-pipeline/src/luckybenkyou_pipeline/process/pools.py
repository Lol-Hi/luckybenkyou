"""Build deduplicated candidate vocab pools from templates and normalized vocab."""

from __future__ import annotations

from typing import Any

from luckybenkyou_pipeline.models.filled import CandidatePool
from luckybenkyou_pipeline.models.template import (
    AdjectiveSlot,
    AdverbSlot,
    GrammarTemplate,
    NounSlot,
    VerbSlot,
)
from luckybenkyou_pipeline.models.vocab import (
    AdjectiveRecord,
    AdverbRecord,
    NounRecord,
    VerbRecord,
    VocabRecord,
)
from luckybenkyou_pipeline.process.expand import PoolSpec, pool_spec_for_slot


def _matches_pool(vocab: VocabRecord, role: str, constraints: dict[str, Any]) -> bool:
    """Return whether a vocab record satisfies a pool's role and constraint filters."""
    if vocab.role != role:
        return False
    if isinstance(vocab, NounRecord):
        allowed = set(constraints.get("valid_subtypes", []))
        return bool(set(vocab.noun_subtypes) & allowed)
    if isinstance(vocab, VerbRecord):
        tr = constraints.get("transitivity", "any")
        if tr == "any":
            return True
        if tr == "vt":
            return vocab.is_transitive
        if tr == "vi":
            return vocab.is_intransitive
        return False
    if isinstance(vocab, AdjectiveRecord):
        adj_classes = constraints.get("adj_classes")
        if not adj_classes:
            return True
        return vocab.conj_class in adj_classes
    return bool(isinstance(vocab, AdverbRecord))


def build_candidate_pools(
    templates: list[GrammarTemplate],
    vocab: list[VocabRecord],
) -> dict[str, CandidatePool]:
    """Deduplicate candidate pools across templates and populate matching vocab_ids.

    Args:
        templates: Validated grammar templates.
        vocab: Normalized vocabulary records.

    Returns:
        Mapping from canonical ``pool_id`` to populated :class:`CandidatePool`.
    """
    pool_specs: dict[str, PoolSpec] = {}
    for tmpl in templates:
        for slot in tmpl.slots:
            if isinstance(slot, (NounSlot, VerbSlot, AdjectiveSlot, AdverbSlot)):
                spec = pool_spec_for_slot(slot)
                pool_specs.setdefault(spec.pool_id, spec)

    pools: dict[str, CandidatePool] = {}
    for pool_id, spec in pool_specs.items():
        matching_ids = sorted(
            v.id for v in vocab if _matches_pool(v, spec.role, spec.constraints)
        )
        pools[pool_id] = CandidatePool(
            id=pool_id,
            role=spec.role,
            constraints=spec.constraints,
            vocab_ids=matching_ids,
        )
    return pools
