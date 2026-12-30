"""Expand hand-authored grammar templates into canonical feature-bundle forms."""

from __future__ import annotations

import itertools
import re
from collections import defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from luckybenkyou_pipeline.models.filled import (
    ExpandedGrammarForm,
    ExpandedResult,
    ExpandedSlot,
    FeatureBundle,
    InlineLexeme,
    QuizType,
)
from luckybenkyou_pipeline.models.template import (
    AdjectiveSlot,
    AdverbSlot,
    FixedLexemeSlot,
    FixedSurfaceSlot,
    FollowResult,
    GrammarTemplate,
    InlineLexemeSpec,
    NounSlot,
    ParticleSlot,
    TemplateSlot,
    VerbSlot,
)
from luckybenkyou_pipeline.models.vocab import InflectableRole, VocabRecord
from luckybenkyou_pipeline.process.matching import vocab_pool_id
from luckybenkyou_pipeline.spec import LoadedSpec


@dataclass(frozen=True)
class VocabPoolSpec:
    """Canonical vocab pool key and constraint definition extracted from a slot."""

    vocab_pool_id: str
    role: InflectableRole
    constraints: dict[str, Any]


@dataclass(frozen=True)
class _ResolvedSlotVariant:
    slot: ExpandedSlot
    constraints: dict[str, Any] | None
    display_name: str
    effective_role: InflectableRole | None


@dataclass(frozen=True)
class _ExpandedBundle:
    bundle: dict[str, str]
    bundle_id: str
    alias: str | None


@dataclass(frozen=True)
class _ResolvedLexeme:
    lexeme_id: str | None
    inline: InlineLexeme | None
    role: InflectableRole
    display_word: str


def compute_bundle_id(spec: LoadedSpec, bundle: dict[str, str] | FeatureBundle) -> str:
    """Compute canonical dot-separated bundle_id per spec/forms.yaml bundle_id_order.

    Args:
        spec: Loaded contract bundle containing ``bundle_id_order`` and token maps.
        bundle: Feature mapping or :class:`FeatureBundle` to encode.

    Returns:
        Canonical dot-separated bundle identifier.

    Raises:
        ValueError: If any feature value lacks an ``id_token`` in ``spec/forms.yaml``.
    """
    bundle_dict = (
        bundle.model_dump(exclude_none=True) if isinstance(bundle, FeatureBundle) else bundle
    )
    features_meta = spec.forms["features"]
    parts: list[str] = []
    for feat in spec.forms["bundle_id_order"]:
        if feat in bundle_dict:
            val = bundle_dict[feat]
            tokens = features_meta[feat]["id_tokens"]
            if val not in tokens:
                raise ValueError(f"Missing id_token for {feat}={val!r}")
            parts.append(str(tokens[val]))
    return ".".join(parts)


def resolve_alias_expr(spec: LoadedSpec, role: str, expr: str) -> dict[str, str]:
    """Resolve an alias or '+'-joined alias combination into a full feature bundle.

    Args:
        spec: Loaded contract bundle from ``spec/``.
        role: Target grammatical role (for example, ``"Verb"``).
        expr: Alias name or ``+``-delimited alias composition expression.

    Returns:
        Full feature dictionary with ``shape`` and all applicable defaults filled.

    Raises:
        ValueError: If an alias is unknown, invalid for ``role``, resolves no
            shape, or introduces features inapplicable to ``(role, shape)``.
    """
    aliases = spec.forms["aliases"]
    merged: dict[str, str] = {}
    for raw_token in expr.split(spec.forms["composition_rules"]["plus_separator"]):
        token = raw_token.strip()
        if token not in aliases:
            raise ValueError(f"Unknown form alias {token!r} in {expr!r}")
        entry = aliases[token]
        allowed_roles = entry.get("roles")
        if allowed_roles is not None and role not in allowed_roles:
            raise ValueError(f"Alias {token!r} is not valid for role {role!r}")
        merged.update(entry["features"])

    shape = merged.get("shape")
    if not shape:
        raise ValueError(f"Alias expression {expr!r} for role {role!r} did not resolve a shape")

    role_shapes = spec.forms["role_shapes"].get(role, {})
    if shape not in role_shapes:
        raise ValueError(f"Shape {shape!r} is not allowed for role {role!r}")

    shape_spec = role_shapes[shape]
    applicable: list[str] = shape_spec["applicable"]
    for key in merged:
        if key != "shape" and key not in applicable:
            raise ValueError(
                f"Feature {key!r} from {expr!r} is not applicable to ({role}, {shape})"
            )

    bundle: dict[str, str] = {"shape": shape}
    for feat in applicable:
        bundle[feat] = merged[feat] if feat in merged else str(shape_spec["defaults"][feat])
    return bundle


def _resolve_matching_alias(
    spec: LoadedSpec, role: str, bundle: dict[str, str], preferred_expr: str
) -> str | None:
    """Find a canonical alias matching bundle, preferring preferred_expr if equivalent."""
    try:
        if resolve_alias_expr(spec, role, preferred_expr) == bundle:
            return preferred_expr
    except ValueError:
        pass

    for alias_name, entry in spec.forms["aliases"].items():
        allowed_roles = entry.get("roles")
        if allowed_roles is not None and role not in allowed_roles:
            continue
        if "shape" not in entry.get("features", {}):
            continue
        try:
            if resolve_alias_expr(spec, role, alias_name) == bundle:
                return str(alias_name)
        except ValueError:
            continue
    return None


def _resolve_vary_values(
    features_meta: dict[str, Any],
    feat: str,
    vals: Sequence[str] | None,
) -> list[str]:
    supported = list(features_meta[feat]["v1_supported"])
    if vals is None:
        return supported

    supported_set = set(supported)
    for val in vals:
        if val not in supported_set:
            raise ValueError(f"vary value {feat}={val!r} is not v1_supported")
    return list(vals)


def _build_vary_map(
    spec: LoadedSpec,
    role: InflectableRole,
    shape: str,
    vary: Sequence[str] | Mapping[str, Sequence[str]],
) -> dict[str, list[str]]:
    features_meta = spec.forms["features"]
    applicable = set(spec.forms["role_shapes"][role][shape]["applicable"])
    items: Iterable[tuple[str, Sequence[str] | None]] = (
        ((feat, None) for feat in vary) if isinstance(vary, Sequence) else vary.items()
    )

    vary_map: dict[str, list[str]] = {}
    for feat, vals in items:
        if feat not in applicable:
            raise ValueError(f"vary feature {feat!r} not applicable to ({role}, {shape})")
        vary_map[feat] = _resolve_vary_values(features_meta, feat, vals)
    return vary_map


def _generate_bundle_candidates(
    spec: LoadedSpec,
    role: InflectableRole,
    exprs: Sequence[str],
    vary: Sequence[str] | Mapping[str, Sequence[str]] | None,
) -> list[tuple[dict[str, str], str]]:
    base_pairs = [(resolve_alias_expr(spec, role, expr), expr) for expr in exprs]
    if not vary:
        return base_pairs

    candidates: list[tuple[dict[str, str], str]] = []
    for base, expr in base_pairs:
        vary_map = _build_vary_map(spec, role, base["shape"], vary)
        keys = list(vary_map.keys())
        for combo in itertools.product(*(vary_map[k] for k in keys)):
            bundle = dict(base)
            for k, val in zip(keys, combo, strict=True):
                bundle[k] = val
            candidates.append((bundle, expr))
    return candidates


def _deduplicate_expanded_bundles(
    spec: LoadedSpec,
    role: InflectableRole,
    candidates: Sequence[tuple[dict[str, str], str]],
) -> list[_ExpandedBundle]:
    expanded: list[_ExpandedBundle] = []
    seen_bundle_ids: set[str] = set()
    for bundle, expr in candidates:
        bid = compute_bundle_id(spec, bundle)
        if bid in seen_bundle_ids:
            continue
        seen_bundle_ids.add(bid)
        alias = _resolve_matching_alias(spec, role, bundle, expr)
        expanded.append(_ExpandedBundle(bundle=bundle, bundle_id=bid, alias=alias))
    return expanded


def _expand_slot_bundles(
    spec: LoadedSpec,
    role: InflectableRole,
    form: str | None,
    forms: list[str] | None,
    vary: Sequence[str] | Mapping[str, Sequence[str]] | None,
) -> list[_ExpandedBundle]:
    """Expand form/forms expressions with optional vary axes into deduplicated bundles."""
    exprs = [form] if form is not None else (forms or [])
    candidates = _generate_bundle_candidates(spec, role, exprs, vary)
    return _deduplicate_expanded_bundles(spec, role, candidates)


def vocab_pool_spec_for_slot(
    slot: NounSlot | VerbSlot | AdjectiveSlot | AdverbSlot,
) -> VocabPoolSpec:
    """Compute canonical deduplicated vocab pool ID and constraints for an inflectable slot.

    Args:
        slot: Inflectable template slot definition.

    Returns:
        Canonical :class:`VocabPoolSpec` with deterministic ``vocab_pool_id`` and constraints.
    """
    if isinstance(slot, NounSlot):
        constraints: dict[str, Any] = {"valid_subtypes": sorted(slot.valid_subtypes)}
        if slot.semantic_tags:
            constraints["semantic_tags"] = sorted(slot.semantic_tags)
    elif isinstance(slot, VerbSlot):
        constraints = {"transitivity": slot.transitivity}
    elif isinstance(slot, AdjectiveSlot) and slot.adj_classes:
        constraints = {"adj_classes": sorted(slot.adj_classes)}
    else:
        constraints = {}

    return VocabPoolSpec(
        vocab_pool_id=vocab_pool_id(slot.role, constraints),
        role=slot.role,
        constraints=constraints,
    )


def _infer_role_from_conj_class(conj_class: str) -> InflectableRole:
    if conj_class.startswith("adj-"):
        return "Adjective"
    if conj_class.startswith("v"):
        return "Verb"
    if conj_class.startswith("adv"):
        return "Adverb"
    return "Noun"


def _display_slot_name(slot_id: str) -> str:
    return re.sub(
        r"^(adj|adv|[a-z])",
        lambda m: m.group(1).capitalize(),
        slot_id,
    )


def _resolve_fixed_lexeme(
    lexeme: str | InlineLexemeSpec,
    vocab_index: Mapping[tuple[str, str], Sequence[VocabRecord]],
) -> _ResolvedLexeme:
    """Resolve a FixedLexemeSlot reference to a vocab_id or inline lexeme fallback."""
    if isinstance(lexeme, InlineLexemeSpec):
        inline = InlineLexeme(
            word=lexeme.word,
            reading=lexeme.reading,
            conj_class=lexeme.conj_class,
            role=lexeme.role,
        )
        return _ResolvedLexeme(
            lexeme_id=None,
            inline=inline,
            role=lexeme.role,
            display_word=lexeme.word,
        )

    word, conj_class = lexeme.split(":", 1)
    matches = vocab_index.get((word, conj_class), ())
    if len(matches) == 1:
        matched = matches[0]
        return _ResolvedLexeme(
            lexeme_id=matched.id,
            inline=None,
            role=matched.role,
            display_word=matched.word,
        )
    if len(matches) > 1:
        readings = {m.reading for m in matches}
        if len(readings) != 1:
            raise ValueError(
                f"Fixed lexeme {lexeme!r} matches multiple entries with conflicting readings: "
                f"{sorted(readings)}"
            )
        shared_reading = next(iter(readings))
        inline = InlineLexeme(
            word=word,
            reading=shared_reading,
            conj_class=conj_class,
            role=matches[0].role,
        )
        return _ResolvedLexeme(
            lexeme_id=None,
            inline=inline,
            role=matches[0].role,
            display_word=word,
        )

    inferred_role = _infer_role_from_conj_class(conj_class)
    inline = InlineLexeme(
        word=word,
        reading=word,
        conj_class=conj_class,
        role=inferred_role,
    )
    return _ResolvedLexeme(
        lexeme_id=None,
        inline=inline,
        role=inferred_role,
        display_word=word,
    )


def _expand_fixed_lexeme_slot(
    slot: FixedLexemeSlot,
    vocab_index: Mapping[tuple[str, str], Sequence[VocabRecord]],
    spec: LoadedSpec,
) -> list[_ResolvedSlotVariant]:
    resolved = _resolve_fixed_lexeme(slot.lexeme, vocab_index)
    bundles = _expand_slot_bundles(spec, resolved.role, slot.form, slot.forms, slot.vary)
    quiz_list: list[QuizType] = list(slot.quiz) if slot.quiz is not None else []
    return [
        _ResolvedSlotVariant(
            slot=ExpandedSlot(
                id=slot.id,
                role="Fixed",
                lexeme_id=resolved.lexeme_id,
                lexeme=resolved.inline,
                features=FeatureBundle.model_validate(eb.bundle),
                bundle_id=eb.bundle_id,
                alias=eb.alias,
                quiz=quiz_list,
            ),
            constraints=None,
            display_name=f"{resolved.display_word}({eb.alias or eb.bundle_id})",
            effective_role=resolved.role,
        )
        for eb in bundles
    ]


def _expand_inflectable_slot(
    slot: NounSlot | VerbSlot | AdjectiveSlot | AdverbSlot,
    spec: LoadedSpec,
) -> list[_ResolvedSlotVariant]:
    pool_spec = vocab_pool_spec_for_slot(slot)
    is_collocated = isinstance(slot, NounSlot) and slot.collocates_with is not None
    bundles = _expand_slot_bundles(spec, slot.role, slot.form, slot.forms, slot.vary)
    slot_title = _display_slot_name(slot.id)
    variants: list[_ResolvedSlotVariant] = []
    for eb in bundles:
        quiz_list: list[QuizType] = (
            list(slot.quiz)
            if slot.quiz is not None
            else ([] if eb.bundle["shape"] == "bare" else ["form"])
        )
        variants.append(
            _ResolvedSlotVariant(
                slot=ExpandedSlot(
                    id=slot.id,
                    role=slot.role,
                    vocab_pool_id=None if is_collocated else pool_spec.vocab_pool_id,
                    features=FeatureBundle.model_validate(eb.bundle),
                    bundle_id=eb.bundle_id,
                    alias=eb.alias,
                    quiz=quiz_list,
                ),
                constraints=pool_spec.constraints,
                display_name=f"{slot_title}({eb.alias or eb.bundle_id})",
                effective_role=slot.role,
            )
        )
    return variants


def _expand_single_slot(
    slot: TemplateSlot,
    vocab_index: Mapping[tuple[str, str], Sequence[VocabRecord]],
    spec: LoadedSpec,
) -> list[_ResolvedSlotVariant]:
    if isinstance(slot, ParticleSlot):
        quiz: list[QuizType] = list(slot.quiz) if slot.quiz is not None else ["particle"]
        return [
            _ResolvedSlotVariant(
                slot=ExpandedSlot(
                    id=slot.id,
                    role="Particle",
                    surface=slot.surface,
                    reading=slot.reading or slot.surface,
                    quiz=quiz,
                    excluded_distractors=[],
                ),
                constraints=None,
                display_name=slot.surface,
                effective_role=None,
            )
        ]

    if isinstance(slot, FixedSurfaceSlot):
        return [
            _ResolvedSlotVariant(
                slot=ExpandedSlot(
                    id=slot.id,
                    role="Fixed",
                    surface=slot.surface,
                    reading=slot.reading or slot.surface,
                    quiz=[],
                ),
                constraints=None,
                display_name=slot.surface,
                effective_role=None,
            )
        ]

    if isinstance(slot, FixedLexemeSlot):
        return _expand_fixed_lexeme_slot(slot, vocab_index, spec)

    return _expand_inflectable_slot(slot, spec)


def _resolve_grammar_result_metadata(
    template: GrammarTemplate,
    variants: tuple[_ResolvedSlotVariant, ...],
    spec: LoadedSpec,
) -> ExpandedResult:
    """Resolve a template's FollowResult or ExplicitResult declaration into an ExpandedResult."""
    res = template.result
    if isinstance(res, FollowResult):
        by_id = {v.slot.id: v for v in variants}
        target = by_id.get(res.follows)
        if target is None:
            raise ValueError(
                f"Template {template.id!r} result.follows={res.follows!r} does not match any slot"
            )
        if (
            target.effective_role is None
            or target.slot.features is None
            or target.slot.bundle_id is None
        ):
            raise ValueError(
                f"Template {template.id!r} cannot follow non-inflectable slot {res.follows!r}"
            )
        return ExpandedResult(
            role=target.effective_role,
            head=target.slot.id,
            features=target.slot.features,
            bundle_id=target.slot.bundle_id,
            constraints=target.constraints,
        )

    bundle = resolve_alias_expr(spec, res.role, res.form)
    bid = compute_bundle_id(spec, bundle)
    constraints: dict[str, Any] | None = None
    if res.role == "Noun":
        noun_constraints: dict[str, Any] = {}
        if res.valid_subtypes:
            noun_constraints["valid_subtypes"] = sorted(res.valid_subtypes)
        if res.semantic_tags:
            noun_constraints["semantic_tags"] = sorted(res.semantic_tags)
        constraints = noun_constraints or None
    elif res.role == "Verb" and res.transitivity:
        constraints = {"transitivity": res.transitivity}
    elif res.role == "Adjective" and res.adj_classes:
        constraints = {"adj_classes": sorted(res.adj_classes)}
    return ExpandedResult(
        role=res.role,
        head=None,
        features=FeatureBundle.model_validate(bundle),
        bundle_id=bid,
        constraints=constraints,
    )


def expand_templates(
    templates: list[GrammarTemplate],
    vocab: list[VocabRecord],
    spec: LoadedSpec,
) -> list[ExpandedGrammarForm]:
    """Expand raw grammar templates into collision-free ExpandedGrammarForms.

    Args:
        templates: Validated grammar templates to expand.
        vocab: Normalized vocabulary records used to resolve fixed lexeme references.
        spec: Loaded contract bundle from ``spec/``.

    Returns:
        Expanded grammar forms with deterministic form IDs and resolved results.

    Raises:
        ValueError: If two expanded forms produce colliding IDs or a template's
            result declaration is invalid.
    """
    vocab_index: dict[tuple[str, str], list[VocabRecord]] = defaultdict(list)
    for v in vocab:
        vocab_index[(v.word, v.conj_class)].append(v)
    forms: list[ExpandedGrammarForm] = []
    seen_form_ids: set[str] = set()

    for template in templates:
        slot_options = [_expand_single_slot(slot, vocab_index, spec) for slot in template.slots]
        for combo in itertools.product(*slot_options):
            bundle_parts = [
                f"{v.slot.id}={v.slot.bundle_id}"
                for v in combo
                if v.slot.bundle_id is not None
            ]
            suffix = "|".join(bundle_parts) if bundle_parts else "base"
            form_id = f"{template.id}#{suffix}"
            if form_id in seen_form_ids:
                raise ValueError(f"Form ID collision detected: {form_id!r}")
            seen_form_ids.add(form_id)

            written = "".join(v.display_name for v in combo)
            result = _resolve_grammar_result_metadata(template, combo, spec)
            forms.append(
                ExpandedGrammarForm(
                    id=form_id,
                    template_id=template.id,
                    written=written,
                    slots=[v.slot for v in combo],
                    result=result,
                )
            )

    return forms
