"""Expand hand-authored grammar templates into canonical feature-bundle forms."""

from __future__ import annotations

import itertools
import re
from dataclasses import dataclass
from typing import Any, cast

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
    ExplicitResult,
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
from luckybenkyou_pipeline.spec import LoadedSpec


@dataclass(frozen=True)
class PoolSpec:
    """Canonical pool key and constraint definition extracted from a slot."""

    pool_id: str
    role: InflectableRole
    constraints: dict[str, Any]


@dataclass(frozen=True)
class _ResolvedSlotVariant:
    slot: ExpandedSlot
    constraints: dict[str, Any] | None
    display_name: str
    effective_role: InflectableRole | None


def compute_bundle_id(spec: LoadedSpec, bundle: dict[str, str] | FeatureBundle) -> str:
    """Compute canonical dot-separated bundle_id per spec/forms.yaml bundle_id_order."""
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
    """Resolve an alias or '+'-joined alias combination into a full feature bundle."""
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


def _expand_slot_bundles(
    spec: LoadedSpec,
    role: InflectableRole,
    form: str | None,
    forms: list[str] | None,
    vary: list[str] | dict[str, list[str]] | None,
) -> list[tuple[dict[str, str], str, str | None]]:
    exprs = [form] if form is not None else (forms or [])
    base_pairs = [(resolve_alias_expr(spec, role, expr), expr) for expr in exprs]

    expanded: list[tuple[dict[str, str], str, str | None]] = []
    seen_bundle_ids: set[str] = set()

    if not vary:
        for bundle, expr in base_pairs:
            bid = compute_bundle_id(spec, bundle)
            if bid not in seen_bundle_ids:
                seen_bundle_ids.add(bid)
                alias = _resolve_matching_alias(spec, role, bundle, expr)
                expanded.append((bundle, bid, alias))
        return expanded

    features_meta = spec.forms["features"]
    role_shapes = spec.forms["role_shapes"][role]

    for base, expr in base_pairs:
        shape = base["shape"]
        applicable = set(role_shapes[shape]["applicable"])
        if isinstance(vary, list):
            vary_map: dict[str, list[str]] = {}
            for feat in vary:
                if feat not in applicable:
                    raise ValueError(f"vary feature {feat!r} not applicable to ({role}, {shape})")
                vary_map[feat] = list(features_meta[feat]["v1_supported"])
        else:
            vary_map = vary
            for feat, vals in vary_map.items():
                if feat not in applicable:
                    raise ValueError(f"vary feature {feat!r} not applicable to ({role}, {shape})")
                supported = set(features_meta[feat]["v1_supported"])
                for val in vals:
                    if val not in supported:
                        raise ValueError(f"vary value {feat}={val!r} is not v1_supported")

        keys = list(vary_map.keys())
        for combo in itertools.product(*(vary_map[k] for k in keys)):
            bundle = dict(base)
            for k, val in zip(keys, combo, strict=True):
                bundle[k] = val
            bid = compute_bundle_id(spec, bundle)
            if bid not in seen_bundle_ids:
                seen_bundle_ids.add(bid)
                alias = _resolve_matching_alias(spec, role, bundle, expr)
                expanded.append((bundle, bid, alias))

    return expanded


def pool_spec_for_slot(slot: NounSlot | VerbSlot | AdjectiveSlot | AdverbSlot) -> PoolSpec:
    """Compute canonical deduplicated pool ID and constraints for an inflectable slot."""
    if isinstance(slot, NounSlot):
        subtypes = sorted(slot.valid_subtypes)
        return PoolSpec(
            pool_id=f"noun[{'|'.join(subtypes)}]",
            role="Noun",
            constraints={"valid_subtypes": subtypes},
        )
    if isinstance(slot, VerbSlot):
        return PoolSpec(
            pool_id=f"verb[{slot.transitivity}]",
            role="Verb",
            constraints={"transitivity": slot.transitivity},
        )
    if isinstance(slot, AdjectiveSlot):
        if slot.adj_classes:
            classes = sorted(slot.adj_classes)
            return PoolSpec(
                pool_id=f"adj[{'|'.join(classes)}]",
                role="Adjective",
                constraints={"adj_classes": classes},
            )
        return PoolSpec(pool_id="adj[any]", role="Adjective", constraints={})
    return PoolSpec(pool_id="adv[any]", role="Adverb", constraints={})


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
    vocab_index: dict[tuple[str, str], VocabRecord],
) -> tuple[str | None, InlineLexeme | None, InflectableRole, str]:
    if isinstance(lexeme, InlineLexemeSpec):
        inline = InlineLexeme(
            word=lexeme.word,
            reading=lexeme.reading,
            conj_class=lexeme.conj_class,
            role=lexeme.role,
        )
        return None, inline, lexeme.role, lexeme.word

    word, conj_class = lexeme.split(":", 1)
    matched = vocab_index.get((word, conj_class))
    if matched is not None:
        return matched.id, None, matched.role, matched.word

    inferred_role = _infer_role_from_conj_class(conj_class)
    inline = InlineLexeme(
        word=word,
        reading=word,
        conj_class=conj_class,
        role=inferred_role,
    )
    return None, inline, inferred_role, word


def _expand_single_slot(
    slot: TemplateSlot,
    vocab_index: dict[tuple[str, str], VocabRecord],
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
        lexeme_id, lexeme_inline, lex_role, display_word = _resolve_fixed_lexeme(
            slot.lexeme, vocab_index
        )
        bundles = _expand_slot_bundles(
            spec,
            lex_role,
            slot.form,
            slot.forms,
            cast(list[str] | dict[str, list[str]] | None, slot.vary),
        )
        variants: list[_ResolvedSlotVariant] = []
        for bundle, bid, alias in bundles:
            quiz_list: list[QuizType] = list(slot.quiz) if slot.quiz is not None else []
            variants.append(
                _ResolvedSlotVariant(
                    slot=ExpandedSlot(
                        id=slot.id,
                        role="Fixed",
                        lexeme_id=lexeme_id,
                        lexeme=lexeme_inline,
                        features=FeatureBundle.model_validate(bundle),
                        bundle_id=bid,
                        alias=alias,
                        quiz=quiz_list,
                    ),
                    constraints=None,
                    display_name=f"{display_word}({alias or bid})",
                    effective_role=lex_role,
                )
            )
        return variants

    # NounSlot | VerbSlot | AdjectiveSlot | AdverbSlot
    pool_spec = pool_spec_for_slot(slot)
    bundles = _expand_slot_bundles(
        spec,
        slot.role,
        slot.form,
        slot.forms,
        cast(list[str] | dict[str, list[str]] | None, slot.vary),
    )
    variants = []
    slot_title = _display_slot_name(slot.id)
    for bundle, bid, alias in bundles:
        quiz_list = (
            list(slot.quiz)
            if slot.quiz is not None
            else ([] if bundle["shape"] == "bare" else ["form"])
        )
        variants.append(
            _ResolvedSlotVariant(
                slot=ExpandedSlot(
                    id=slot.id,
                    role=slot.role,
                    pool=pool_spec.pool_id,
                    features=FeatureBundle.model_validate(bundle),
                    bundle_id=bid,
                    alias=alias,
                    quiz=quiz_list,
                    grammar_candidates=[],
                ),
                constraints=pool_spec.constraints,
                display_name=f"{slot_title}({alias or bid})",
                effective_role=slot.role,
            )
        )
    return variants


def _resolve_result(
    template: GrammarTemplate,
    variants: tuple[_ResolvedSlotVariant, ...],
    spec: LoadedSpec,
) -> ExpandedResult:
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

    assert isinstance(res, ExplicitResult)
    bundle = resolve_alias_expr(spec, res.role, res.form)
    bid = compute_bundle_id(spec, bundle)
    constraints: dict[str, Any] | None = None
    if res.role == "Noun" and res.valid_subtypes:
        constraints = {"valid_subtypes": sorted(res.valid_subtypes)}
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
    """Expand raw grammar templates into collision-free ExpandedGrammarForms."""
    vocab_index: dict[tuple[str, str], VocabRecord] = {
        (v.word, v.conj_class): v for v in vocab
    }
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
            result = _resolve_result(template, combo, spec)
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
