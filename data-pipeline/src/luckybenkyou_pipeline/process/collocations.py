"""Pre-compute per-driver-verb narrowed collocation pools and prune unreachable pools."""

from __future__ import annotations

import hashlib
from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass
from typing import Any, cast

from luckybenkyou_pipeline.models.filled import (
    CollocationPoolRef,
    ExpandedGrammarForm,
    ExpandedSlot,
    GrammarCandidatePool,
    SlotCollocations,
    VocabCandidatePool,
)
from luckybenkyou_pipeline.models.template import CollocationSpec, GrammarTemplate, NounSlot
from luckybenkyou_pipeline.models.vocab import JLPTLevel, NounSubtype, VocabRecord
from luckybenkyou_pipeline.process.grammar_pools import (
    build_grammar_pool_for_constraints,
    index_forms_by_role_bundle,
)
from luckybenkyou_pipeline.process.matching import (
    GrammaticalTraits,
    grammar_pool_id,
    matches_constraints,
    traits_from_vocab,
    vocab_pool_id,
)
from luckybenkyou_pipeline.process.verb_collocations import VerbCollocationTable
from luckybenkyou_pipeline.spec import LoadedSpec
from luckybenkyou_pipeline.validate.validator import ValidationIssueError


@dataclass(frozen=True)
class CollocatedSlotMeta:
    """Static template metadata preserved for a collocated ``NounSlot``."""

    colloc: CollocationSpec
    valid_subtypes: tuple[NounSubtype, ...]
    semantic_tags: frozenset[str]


def extract_collocated_slot_meta(
    templates: Sequence[GrammarTemplate],
) -> dict[tuple[str, str], CollocatedSlotMeta]:
    """Index collocation metadata by ``(template_id, slot_id)``."""
    meta: dict[tuple[str, str], CollocatedSlotMeta] = {}
    for tmpl in templates:
        for slot in tmpl.slots:
            if isinstance(slot, NounSlot) and slot.collocates_with is not None:
                meta[(tmpl.id, slot.id)] = CollocatedSlotMeta(
                    colloc=slot.collocates_with,
                    valid_subtypes=tuple(sorted(slot.valid_subtypes)),
                    semantic_tags=frozenset(slot.semantic_tags or ()),
                )
    return meta


def _prune_implied_ancestors(
    tags: frozenset[str],
    closures: Mapping[str, frozenset[str]],
) -> tuple[str, ...]:
    """Drop ancestor tags already entailed by a narrower tag in ``tags``."""
    kept: list[str] = []
    for tag in sorted(tags):
        implied_by_narrower = any(
            other != tag and tag in closures.get(other, frozenset({other}))
            for other in tags
        )
        if not implied_by_narrower:
            kept.append(tag)
    return tuple(kept)


def intersect_semantic_tags(
    slot_tags: frozenset[str],
    verb_tags: frozenset[str],
    closures: Mapping[str, frozenset[str]],
) -> tuple[str, ...]:
    """Compute minimal canonical semantic tags for ``slot_tags`` intersected with ``verb_tags``.

    When ``slot_tags`` and ``verb_tags`` share hierarchical pairs (for example
    ``person`` and ``animate``, or ``object`` and ``footwear``), returns the
    narrower tags with redundant ancestors pruned. When they are orthogonal (for
    example ``place`` and ``food``), returns their sorted union for display while
    :func:`required_tag_groups_for_intersection` enforces conjunctive matching.
    """
    if not verb_tags:
        return ()
    if not slot_tags:
        return _prune_implied_ancestors(verb_tags, closures)

    hierarchical = frozenset(
        tag
        for tag in (slot_tags | verb_tags)
        if (closures.get(tag, frozenset({tag})) & slot_tags)
        and (closures.get(tag, frozenset({tag})) & verb_tags)
    )
    if hierarchical:
        return _prune_implied_ancestors(hierarchical, closures)
    return tuple(sorted(slot_tags | verb_tags))


def required_tag_groups_for_intersection(
    slot_tags: frozenset[str],
    verb_tags: frozenset[str],
    closures: Mapping[str, frozenset[str]],
) -> tuple[frozenset[str], ...]:
    """Return conjunctive tag groups enforcing exact closure intersection."""
    if not verb_tags:
        return ()
    if not slot_tags:
        return (verb_tags,)

    # Check if every (slot_tag, verb_tag) pair is hierarchically ordered so a single
    # minimal disjunctive set is exact; otherwise enforce both groups conjunctively.
    all_hierarchical = all(
        (v in closures.get(s, frozenset({s}))) or (s in closures.get(v, frozenset({v})))
        for s in slot_tags
        for v in verb_tags
    )
    if all_hierarchical:
        return (frozenset(intersect_semantic_tags(slot_tags, verb_tags, closures)),)
    return (slot_tags, verb_tags)


def _narrowed_vocab_pool_id(
    constraints: Mapping[str, Any],
    required_groups: Sequence[frozenset[str]],
) -> str:
    base_id = vocab_pool_id("Noun", constraints)
    if len(required_groups) <= 1:
        return base_id
    digest = hashlib.sha256(
        "&".join("|".join(sorted(g)) for g in required_groups).encode("utf-8")
    ).hexdigest()[:8]
    return f"{base_id}#conj={digest}"


def _narrowed_grammar_pool_id(
    constraints: Mapping[str, Any],
    bundle_id: str,
    outer_level: JLPTLevel,
    required_groups: Sequence[frozenset[str]],
) -> str:
    base_id = grammar_pool_id("Noun", constraints, bundle_id, outer_level)
    if len(required_groups) <= 1:
        return base_id
    digest = hashlib.sha256(
        "&".join("|".join(sorted(g)) for g in required_groups).encode("utf-8")
    ).hexdigest()[:8]
    return f"{base_id}#conj={digest}"


def _narrowed_driver_pool_id(
    base_pool: VocabCandidatePool,
    surviving_ids: Sequence[str],
) -> str:
    tr = str(base_pool.constraints.get("transitivity", "any"))
    payload = f"{base_pool.id}\0" + "\0".join(surviving_ids)
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()[:12]
    return f"verb[{tr},colloc={digest}]"


def _prune_unreachable_pools(
    forms: Sequence[ExpandedGrammarForm],
    vocab_pools: dict[str, VocabCandidatePool],
    grammar_pools: dict[str, GrammarCandidatePool],
) -> tuple[dict[str, VocabCandidatePool], dict[str, GrammarCandidatePool]]:
    used_vocab: set[str] = set()
    used_grammar: set[str] = set()
    for form in forms:
        for slot in form.slots:
            if slot.vocab_pool_id is not None:
                used_vocab.add(slot.vocab_pool_id)
            if slot.grammar_pool_id is not None:
                used_grammar.add(slot.grammar_pool_id)
            if slot.collocations is not None:
                for ref in slot.collocations.by_vocab_id.values():
                    if ref.vocab_pool_id is not None:
                        used_vocab.add(ref.vocab_pool_id)
                    if ref.grammar_pool_id is not None:
                        used_grammar.add(ref.grammar_pool_id)

    pruned_vocab = {k: v for k, v in sorted(vocab_pools.items()) if k in used_vocab}
    pruned_grammar = {k: v for k, v in sorted(grammar_pools.items()) if k in used_grammar}
    return pruned_vocab, pruned_grammar


def _build_narrowed_noun_vocab_pool(
    *,
    vp_id: str,
    constraints: dict[str, Any],
    required_groups: tuple[frozenset[str], ...],
    noun_traits: Sequence[tuple[str, GrammaticalTraits]],
    vocab_cache: dict[str, VocabCandidatePool | None],
) -> VocabCandidatePool | None:
    if vp_id in vocab_cache:
        return vocab_cache[vp_id]
    matching_ids = sorted(
        nid
        for nid, traits in noun_traits
        if matches_constraints(traits, "Noun", constraints, required_tag_groups=required_groups)
    )
    pool = (
        VocabCandidatePool(
            id=vp_id,
            role="Noun",
            constraints=constraints,
            vocab_ids=matching_ids,
        )
        if matching_ids
        else None
    )
    vocab_cache[vp_id] = pool
    return pool


def populate_collocations(
    *,
    forms: list[ExpandedGrammarForm],
    vocab: Sequence[VocabRecord],
    vocab_pools: dict[str, VocabCandidatePool],
    grammar_pools: dict[str, GrammarCandidatePool],
    collocated_meta: Mapping[tuple[str, str], CollocatedSlotMeta],
    template_levels: Mapping[str, str],
    no_nesting_slots: Collection[tuple[str, str]],
    collocation_table: VerbCollocationTable | None,
    spec: LoadedSpec,
) -> tuple[
    list[ExpandedGrammarForm], dict[str, VocabCandidatePool], dict[str, GrammarCandidatePool]
]:
    """Resolve and attach narrowed collocation pools for all collocated ``NounSlot``s.

    Raises:
        ValidationIssueError: If collocated templates are built without verb collocation
            resolution (``collocation_table is None``) or if any driver verb slot ends
            with zero surviving candidate verbs.
    """
    if not collocated_meta:
        return forms, dict(sorted(vocab_pools.items())), dict(sorted(grammar_pools.items()))

    if collocation_table is None:
        sample = sorted(collocated_meta.keys())[0]
        raise ValidationIssueError(
            f"Template {sample[0]!r} slot {sample[1]!r} uses collocates_with, which requires "
            "semantic tagging and verb collocation resolution"
        )

    noun_traits = [
        (v.id, traits_from_vocab(v)) for v in vocab if v.role == "Noun"
    ]
    by_role_bundle = index_forms_by_role_bundle(forms, template_levels)

    out_vocab_pools = dict(vocab_pools)
    out_grammar_pools = dict(grammar_pools)
    vocab_cache: dict[str, VocabCandidatePool | None] = {}
    grammar_cache: dict[str, GrammarCandidatePool | None] = {}

    updated_forms: list[ExpandedGrammarForm] = []
    for form in forms:
        outer_level = cast(JLPTLevel, template_levels[form.template_id])
        slots_by_id = {slot.id: slot for slot in form.slots}
        grouped_deps: dict[str, list[tuple[ExpandedSlot, CollocatedSlotMeta]]] = {}

        for slot in form.slots:
            meta = collocated_meta.get((form.template_id, slot.id))
            if meta is not None:
                grouped_deps.setdefault(meta.colloc.slot, []).append((slot, meta))

        if not grouped_deps:
            updated_forms.append(form)
            continue

        slot_updates: dict[str, dict[str, Any]] = {}
        for driver_slot_id, dep_entries in grouped_deps.items():
            driver_slot = slots_by_id[driver_slot_id]
            if driver_slot.vocab_pool_id is None:
                raise ValidationIssueError(
                    f"Form {form.id!r} driver slot {driver_slot_id!r} has no vocab_pool_id"
                )
            base_driver_pool = out_vocab_pools[driver_slot.vocab_pool_id]
            driver_features = (
                driver_slot.features.model_dump(exclude_none=True)
                if driver_slot.features is not None
                else None
            )

            surviving_verbs: list[str] = []
            staged_vocab_pools: dict[str, VocabCandidatePool] = {}
            staged_grammar_pools: dict[str, GrammarCandidatePool] = {}
            per_dep_refs: dict[str, dict[str, CollocationPoolRef]] = {
                dep_slot.id: {} for dep_slot, _ in dep_entries
            }

            for verb_id in base_driver_pool.vocab_ids:
                verb_ok = True
                verb_staged_vocab: dict[str, VocabCandidatePool] = {}
                verb_staged_grammar: dict[str, GrammarCandidatePool] = {}
                verb_refs: dict[str, CollocationPoolRef] = {}

                for dep_slot, meta in dep_entries:
                    verb_tags = collocation_table.tags_for(
                        verb_id, driver_features, meta.colloc.arg
                    )
                    if not verb_tags:
                        verb_ok = False
                        break

                    groups = required_tag_groups_for_intersection(
                        meta.semantic_tags, verb_tags, spec.semantic_closures
                    )
                    display_tags = intersect_semantic_tags(
                        meta.semantic_tags, verb_tags, spec.semantic_closures
                    )
                    constraints: dict[str, Any] = {
                        "valid_subtypes": list(meta.valid_subtypes),
                        "semantic_tags": list(display_tags),
                    }

                    vp_id = _narrowed_vocab_pool_id(constraints, groups)
                    v_pool = _build_narrowed_noun_vocab_pool(
                        vp_id=vp_id,
                        constraints=constraints,
                        required_groups=groups,
                        noun_traits=noun_traits,
                        vocab_cache=vocab_cache,
                    )
                    if v_pool is not None:
                        verb_staged_vocab[v_pool.id] = v_pool

                    g_pool: GrammarCandidatePool | None = None
                    if (
                        (form.template_id, dep_slot.id) not in no_nesting_slots
                        and dep_slot.bundle_id is not None
                    ):
                        gp_id = _narrowed_grammar_pool_id(
                            constraints, dep_slot.bundle_id, outer_level, groups
                        )
                        if gp_id in grammar_cache:
                            g_pool = grammar_cache[gp_id]
                        else:
                            built_gp = build_grammar_pool_for_constraints(
                                role="Noun",
                                slot_constraints=constraints,
                                bundle_id=dep_slot.bundle_id,
                                outer_level=outer_level,
                                by_role_bundle=by_role_bundle,
                                tag_closures=spec.semantic_closures,
                                required_tag_groups=groups,
                            )
                            if built_gp is not None and gp_id != built_gp.id:
                                built_gp = built_gp.model_copy(update={"id": gp_id})
                            grammar_cache[gp_id] = built_gp
                            g_pool = built_gp
                        if g_pool is not None:
                            verb_staged_grammar[g_pool.id] = g_pool

                    if v_pool is None and g_pool is None:
                        verb_ok = False
                        break

                    verb_refs[dep_slot.id] = CollocationPoolRef(
                        vocab_pool_id=v_pool.id if v_pool is not None else None,
                        grammar_pool_id=g_pool.id if g_pool is not None else None,
                    )

                if verb_ok:
                    surviving_verbs.append(verb_id)
                    staged_vocab_pools.update(verb_staged_vocab)
                    staged_grammar_pools.update(verb_staged_grammar)
                    for dep_slot_id, ref in verb_refs.items():
                        per_dep_refs[dep_slot_id][verb_id] = ref

            if not surviving_verbs:
                raise ValidationIssueError(
                    f"Form {form.id!r} driver slot {driver_slot_id!r} has 0 surviving verbs "
                    "after collocation filtering"
                )

            out_vocab_pools.update(staged_vocab_pools)
            out_grammar_pools.update(staged_grammar_pools)

            sorted_surviving = sorted(surviving_verbs)
            if sorted_surviving == sorted(base_driver_pool.vocab_ids):
                new_driver_pool_id = base_driver_pool.id
            else:
                new_driver_pool_id = _narrowed_driver_pool_id(base_driver_pool, sorted_surviving)
                if new_driver_pool_id not in out_vocab_pools:
                    out_vocab_pools[new_driver_pool_id] = VocabCandidatePool(
                        id=new_driver_pool_id,
                        role="Verb",
                        constraints=dict(base_driver_pool.constraints),
                        vocab_ids=sorted_surviving,
                    )

            slot_updates[driver_slot_id] = {"vocab_pool_id": new_driver_pool_id}
            for dep_slot, _ in dep_entries:
                slot_updates[dep_slot.id] = {
                    "vocab_pool_id": None,
                    "grammar_pool_id": None,
                    "collocations": SlotCollocations(
                        driver_slot=driver_slot_id,
                        by_vocab_id=per_dep_refs[dep_slot.id],
                    ),
                }

        new_slots = [
            slot.model_copy(update=slot_updates[slot.id]) if slot.id in slot_updates else slot
            for slot in form.slots
        ]
        updated_forms.append(form.model_copy(update={"slots": new_slots}))

    pruned_vocab, pruned_grammar = _prune_unreachable_pools(
        updated_forms, out_vocab_pools, out_grammar_pools
    )
    return updated_forms, pruned_vocab, pruned_grammar
