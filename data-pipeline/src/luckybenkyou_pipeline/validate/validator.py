"""Validate templates, vocab, and filled output against spec/schemas/ and spec/*.yaml."""

from __future__ import annotations

import json
from collections.abc import Sequence
from pathlib import Path
from typing import Any

import jsonschema

from luckybenkyou_pipeline.models.filled import (
    ExpandedGrammarForm,
    ExpandedSlot,
    FilledGrammarOutput,
    GrammarCandidatePool,
    VocabCandidatePool,
)
from luckybenkyou_pipeline.models.template import (
    ExplicitResult,
    FixedLexemeSlot,
    FixedSurfaceSlot,
    FollowResult,
    GrammarTemplate,
    NounSlot,
    ParticleSlot,
    TemplateSlot,
)
from luckybenkyou_pipeline.models.vocab import NounRecord, VocabRecord
from luckybenkyou_pipeline.process.expand import (
    compute_bundle_id,
    expand_templates,
    resolve_alias_expr,
)
from luckybenkyou_pipeline.process.matching import (
    jlpt_at_most,
    matches_constraints,
    traits_from_result,
)
from luckybenkyou_pipeline.spec import LoadedSpec


class ValidationIssueError(ValueError):
    """Raised when templates, vocab, or filled output violate spec contracts."""


def validate_vocab(vocab: Sequence[VocabRecord], spec: LoadedSpec) -> None:
    """Validate normalized vocab records against vocab.schema.json, conj classes, and tags.

    Args:
        vocab: Normalized vocabulary records to check.
        spec: Loaded contract bundle containing ``supported_classes`` and semantic taxonomy.

    Raises:
        ValidationIssueError: If JSON Schema validation, ID uniqueness, conjugation class,
            or semantic tag closure/animacy invariants fail.
    """
    try:
        jsonschema.validate(
            instance=[record.model_dump() for record in vocab],
            schema=spec.schemas["vocab"],
        )
    except jsonschema.ValidationError as exc:
        raise ValidationIssueError(
            f"Vocab JSON schema validation failed: {exc.message}"
        ) from exc

    seen_ids: set[str] = set()
    for record in vocab:
        if record.id in seen_ids:
            raise ValidationIssueError(f"Duplicate vocab id: {record.id!r}")
        seen_ids.add(record.id)
        if record.conj_class not in spec.supported_classes:
            raise ValidationIssueError(
                f"Vocab {record.id!r} uses unsupported conj_class {record.conj_class!r}"
            )
        if isinstance(record, NounRecord) and record.semantic_tags:
            tag_set = set(record.semantic_tags)
            unknown = tag_set - spec.semantic_tags
            if unknown:
                raise ValidationIssueError(
                    f"Vocab {record.id!r} has unknown semantic_tags: {sorted(unknown)}"
                )
            for tag in tag_set:
                missing_implied = spec.semantic_closures[tag] - tag_set
                if missing_implied:
                    raise ValidationIssueError(
                        f"Vocab {record.id!r} semantic_tags missing implied tag(s) "
                        f"{sorted(missing_implied)} for {tag!r}"
                    )
            animacy = tag_set & spec.animacy_tags
            if len(animacy) != 1:
                raise ValidationIssueError(
                    f"Vocab {record.id!r} tagged noun must have exactly 1 animacy tag, "
                    f"got {sorted(animacy)}"
                )


def _validate_template_slots(
    tmpl: GrammarTemplate,
    spec: LoadedSpec,
) -> dict[str, TemplateSlot]:
    slot_map: dict[str, TemplateSlot] = {}
    for slot in tmpl.slots:
        if slot.id in slot_map:
            raise ValidationIssueError(
                f"Duplicate slot id {slot.id!r} in template {tmpl.id!r}"
            )
        slot_map[slot.id] = slot

        if isinstance(slot, NounSlot) and slot.semantic_tags:
            unknown_tags = set(slot.semantic_tags) - spec.semantic_tags
            if unknown_tags:
                raise ValidationIssueError(
                    f"Template {tmpl.id!r} slot {slot.id!r} has unknown semantic_tags: "
                    f"{sorted(unknown_tags)}"
                )

        if isinstance(slot, FixedLexemeSlot):
            conj_class = (
                slot.lexeme.split(":", 1)[1]
                if isinstance(slot.lexeme, str)
                else slot.lexeme.conj_class
            )
            if conj_class not in spec.supported_classes:
                raise ValidationIssueError(
                    f"Template {tmpl.id!r} slot {slot.id!r} uses unsupported "
                    f"conj_class {conj_class!r}"
                )
    return slot_map


def _validate_template_result(
    tmpl: GrammarTemplate,
    slot_map: dict[str, TemplateSlot],
    spec: LoadedSpec,
) -> None:
    res = tmpl.result
    if isinstance(res, FollowResult):
        target = slot_map.get(res.follows)
        if target is None:
            raise ValidationIssueError(
                f"Template {tmpl.id!r} result.follows={res.follows!r} does not exist in slots"
            )
        if isinstance(target, (ParticleSlot, FixedSurfaceSlot)):
            raise ValidationIssueError(
                f"Template {tmpl.id!r} cannot follow non-inflectable slot {res.follows!r}"
            )
    elif isinstance(res, ExplicitResult):
        if res.semantic_tags:
            unknown_tags = set(res.semantic_tags) - spec.semantic_tags
            if unknown_tags:
                raise ValidationIssueError(
                    f"Template {tmpl.id!r} explicit result has unknown semantic_tags: "
                    f"{sorted(unknown_tags)}"
                )
        try:
            resolve_alias_expr(spec, res.role, res.form)
        except ValueError as exc:
            raise ValidationIssueError(
                f"Template {tmpl.id!r} explicit result error: {exc}"
            ) from exc


def _validate_single_template(
    tmpl: GrammarTemplate,
    spec: LoadedSpec,
) -> None:
    slot_map = _validate_template_slots(tmpl, spec)
    _validate_template_result(tmpl, slot_map, spec)
    try:
        expand_templates([tmpl], [], spec)
    except ValueError as exc:
        raise ValidationIssueError(f"Template {tmpl.id!r} expansion error: {exc}") from exc


def validate_templates_data(
    raw_templates: list[dict[str, Any]],
    spec: LoadedSpec,
) -> list[GrammarTemplate]:
    """Validate raw template JSON objects against schema and spec/forms.yaml.

    Args:
        raw_templates: Raw template dictionaries parsed from JSON files.
        spec: Loaded contract bundle from ``spec/``.

    Returns:
        Validated :class:`GrammarTemplate` models.

    Raises:
        ValidationIssueError: If JSON Schema validation, Pydantic parsing,
            uniqueness, slot checks, or dry-run expansion fails.
    """
    try:
        jsonschema.validate(instance=raw_templates, schema=spec.schemas["grammar-template"])
    except jsonschema.ValidationError as exc:
        raise ValidationIssueError(
            f"Template JSON schema validation failed: {exc.message}"
        ) from exc

    templates = [GrammarTemplate.model_validate(item) for item in raw_templates]
    seen_ids: set[str] = set()
    for tmpl in templates:
        if tmpl.id in seen_ids:
            raise ValidationIssueError(f"Duplicate template id {tmpl.id!r}")
        seen_ids.add(tmpl.id)
        _validate_single_template(tmpl, spec)
    return templates


def load_and_validate_templates(
    templates_dir: Path,
    spec: LoadedSpec,
    levels: Sequence[str] | None = None,
) -> tuple[list[GrammarTemplate], dict[str, dict[str, Any]]]:
    """Load all *.json template files recursively, validate them, and optionally filter levels.

    Args:
        templates_dir: Root directory containing template JSON files.
        spec: Loaded contract bundle from ``spec/``.
        levels: Optional JLPT level filter (e.g. ``["N5"]``). All templates are
            validated before filtering.

    Returns:
        Tuple of ``(selected_templates, raw_templates_by_id)``.

    Raises:
        ValidationIssueError: If no JSON files exist, a file is not a JSON array,
            or any template fails validation.
    """
    files = sorted(templates_dir.rglob("*.json"))
    if not files:
        raise ValidationIssueError(f"No template JSON files found under {templates_dir}")

    all_raw: list[dict[str, Any]] = []
    for path in files:
        parsed = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(parsed, list):
            raise ValidationIssueError(f"Template file {path} must contain a JSON array")
        all_raw.extend(parsed)

    all_templates = validate_templates_data(all_raw, spec)
    allowed_levels = {lvl.strip().upper() for lvl in levels} if levels else None

    selected_templates: list[GrammarTemplate] = []
    raw_by_id: dict[str, dict[str, Any]] = {}
    for tmpl, raw in zip(all_templates, all_raw, strict=True):
        if allowed_levels is not None and tmpl.jlpt_level not in allowed_levels:
            continue
        selected_templates.append(tmpl)
        raw_by_id[tmpl.id] = raw

    return selected_templates, raw_by_id


def _validate_bundle_against_role_shapes(
    spec: LoadedSpec,
    role: str,
    features: dict[str, str],
    bundle_id: str,
    context: str,
) -> None:
    """Verify features match role_shapes in spec/forms.yaml and equal bundle_id."""
    shape = features.get("shape")
    role_shapes = spec.forms["role_shapes"].get(role, {})
    if not shape or shape not in role_shapes:
        raise ValidationIssueError(f"{context}: invalid shape {shape!r} for role {role!r}")

    applicable = set(role_shapes[shape]["applicable"])
    for key in features:
        if key != "shape" and key not in applicable:
            raise ValidationIssueError(
                f"{context}: feature {key!r} not applicable to ({role}, {shape})"
            )

    try:
        expected_bid = compute_bundle_id(spec, features)
    except ValueError as exc:
        raise ValidationIssueError(f"{context}: {exc}") from exc

    if bundle_id != expected_bid:
        raise ValidationIssueError(
            f"{context}: bundle_id {bundle_id!r} != expected {expected_bid!r}"
        )


def _validate_vocab_pools(
    vocab_pools: dict[str, VocabCandidatePool],
    vocab_ids: set[str] | None,
) -> None:
    for vpool in vocab_pools.values():
        if "semantic_tags" in vpool.constraints and not vpool.vocab_ids:
            raise ValidationIssueError(
                f"Semantic vocab pool {vpool.id!r} matched 0 vocabulary records"
            )
        if vocab_ids is not None:
            missing = set(vpool.vocab_ids) - vocab_ids
            if missing:
                raise ValidationIssueError(
                    f"Vocab pool {vpool.id!r} references unknown vocab_ids: {sorted(missing)[:5]}"
                )


def _validate_grammar_pools(
    grammar_pools: dict[str, GrammarCandidatePool] | None,
    forms_by_id: dict[str, ExpandedGrammarForm],
    template_levels: dict[str, str],
    spec: LoadedSpec,
) -> None:
    if grammar_pools is None:
        return
    shape_rev = {v: k for k, v in spec.forms["features"]["shape"]["id_tokens"].items()}
    for gp_key, gp in grammar_pools.items():
        if gp.id != gp_key:
            raise ValidationIssueError(f"Grammar pool key {gp_key!r} != id {gp.id!r}")
        parts = gp.bundle_id.split(".")
        shape = shape_rev.get(parts[0])
        role_shapes = spec.forms["role_shapes"].get(gp.role, {})
        if not shape or shape not in role_shapes:
            raise ValidationIssueError(
                f"Grammar pool {gp.id!r} has invalid bundle_id {gp.bundle_id!r} "
                f"for role {gp.role!r}"
            )
        applicable = role_shapes[shape]["applicable"]
        if len(parts) != 1 + len(applicable):
            raise ValidationIssueError(
                f"Grammar pool {gp.id!r} bundle_id {gp.bundle_id!r} part count mismatch"
            )
        for fid in gp.form_ids:
            cand = forms_by_id.get(fid)
            if cand is None:
                raise ValidationIssueError(
                    f"Grammar pool {gp.id!r} references unknown form {fid!r}"
                )
            if cand.result.role != gp.role or cand.result.bundle_id != gp.bundle_id:
                raise ValidationIssueError(
                    f"Grammar pool {gp.id!r} member {fid!r} mismatches role/bundle"
                )
            cand_level = template_levels[cand.template_id]
            if not jlpt_at_most(cand_level, gp.max_jlpt_level):
                raise ValidationIssueError(
                    f"Grammar pool {gp.id!r} member {fid!r} level {cand_level} "
                    f"exceeds max_jlpt_level {gp.max_jlpt_level}"
                )
            if not matches_constraints(
                traits_from_result(cand.result),
                gp.role,
                gp.constraints,
                tag_closures=spec.semantic_closures,
            ):
                raise ValidationIssueError(
                    f"Grammar pool {gp.id!r} member {fid!r} violates pool constraints"
                )


def _validate_slot_bundle_id(
    spec: LoadedSpec,
    form_id: str,
    slot: ExpandedSlot,
) -> None:
    """Validate that an expanded slot's features and bundle_id are consistent."""
    if slot.features is None:
        return
    if slot.bundle_id is None:
        raise ValidationIssueError(
            f"Form {form_id!r} slot {slot.id!r} has features without bundle_id"
        )

    context = f"Form {form_id!r} slot {slot.id!r}"
    role_for_bundle = slot.lexeme.role if slot.lexeme is not None else slot.role
    if role_for_bundle != "Fixed":
        _validate_bundle_against_role_shapes(
            spec,
            role_for_bundle,
            slot.features.model_dump(exclude_none=True),
            slot.bundle_id,
            context,
        )
    else:
        try:
            expected_bid = compute_bundle_id(spec, slot.features)
        except ValueError as exc:
            raise ValidationIssueError(f"{context}: {exc}") from exc
        if slot.bundle_id != expected_bid:
            raise ValidationIssueError(
                f"{context}: bundle_id {slot.bundle_id!r} != expected {expected_bid!r}"
            )


def _validate_particle_slot(
    form_id: str,
    slot: ExpandedSlot,
    spec: LoadedSpec,
) -> None:
    _validate_slot_bundle_id(spec, form_id, slot)


def _validate_fixed_slot(
    form_id: str,
    slot: ExpandedSlot,
    vocab_ids: set[str] | None,
    spec: LoadedSpec,
) -> None:
    if slot.lexeme is not None and slot.lexeme.conj_class not in spec.supported_classes:
        raise ValidationIssueError(
            f"Form {form_id!r} slot {slot.id!r} inline lexeme uses unsupported "
            f"conj_class {slot.lexeme.conj_class!r}"
        )
    if vocab_ids is not None and slot.lexeme_id is not None and slot.lexeme_id not in vocab_ids:
        raise ValidationIssueError(
            f"Form {form_id!r} slot {slot.id!r} references unknown lexeme_id {slot.lexeme_id!r}"
        )
    _validate_slot_bundle_id(spec, form_id, slot)


def _validate_inflectable_slot(
    form_id: str,
    outer_level: str,
    slot: ExpandedSlot,
    vocab_pools: dict[str, VocabCandidatePool],
    grammar_pools: dict[str, GrammarCandidatePool],
    spec: LoadedSpec,
) -> None:
    if slot.vocab_pool_id is not None and slot.vocab_pool_id not in vocab_pools:
        raise ValidationIssueError(
            f"Form {form_id!r} slot {slot.id!r} references unknown "
            f"vocab_pool_id {slot.vocab_pool_id!r}"
        )
    _validate_slot_bundle_id(spec, form_id, slot)
    if slot.grammar_pool_id is not None:
        if slot.grammar_pool_id not in grammar_pools:
            raise ValidationIssueError(
                f"Form {form_id!r} slot {slot.id!r} references unknown "
                f"grammar_pool_id {slot.grammar_pool_id!r}"
            )
        gp = grammar_pools[slot.grammar_pool_id]
        if gp.role != slot.role or gp.bundle_id != slot.bundle_id:
            raise ValidationIssueError(
                f"Form {form_id!r} slot {slot.id!r} grammar_pool_id {slot.grammar_pool_id!r} "
                f"mismatches slot role/bundle"
            )
        if not jlpt_at_most(gp.max_jlpt_level, outer_level):
            raise ValidationIssueError(
                f"Form {form_id!r} slot {slot.id!r} grammar_pool_id {slot.grammar_pool_id!r} "
                f"exceeds outer JLPT level {outer_level}"
            )


def _validate_slot(
    form_id: str,
    outer_level: str,
    slot: ExpandedSlot,
    vocab_pools: dict[str, VocabCandidatePool],
    grammar_pools: dict[str, GrammarCandidatePool],
    vocab_ids: set[str] | None,
    spec: LoadedSpec,
) -> None:
    if slot.role == "Particle":
        _validate_particle_slot(form_id, slot, spec)
    elif slot.role == "Fixed":
        _validate_fixed_slot(form_id, slot, vocab_ids, spec)
    else:
        _validate_inflectable_slot(
            form_id, outer_level, slot, vocab_pools, grammar_pools, spec
        )


def _validate_form(
    form: ExpandedGrammarForm,
    output: FilledGrammarOutput,
    template_levels: dict[str, str],
    vocab_ids: set[str] | None,
    spec: LoadedSpec,
) -> None:
    if form.template_id not in template_levels:
        raise ValidationIssueError(
            f"Form {form.id!r} references unknown template_id {form.template_id!r}"
        )

    outer_level = template_levels[form.template_id]
    slot_ids: set[str] = set()
    for slot in form.slots:
        if slot.id in slot_ids:
            raise ValidationIssueError(f"Form {form.id!r} has duplicate slot id {slot.id!r}")
        slot_ids.add(slot.id)
        _validate_slot(
            form.id,
            outer_level,
            slot,
            output.vocab_pools,
            output.grammar_pools,
            vocab_ids,
            spec,
        )

    res = form.result
    if res.head is not None and res.head not in slot_ids:
        raise ValidationIssueError(
            f"Form {form.id!r} result.head={res.head!r} not in form slots"
        )
    _validate_bundle_against_role_shapes(
        spec,
        res.role,
        res.features.model_dump(exclude_none=True),
        res.bundle_id,
        f"Form {form.id!r} result",
    )


def validate_filled_output(
    filled_data: dict[str, Any] | FilledGrammarOutput,
    spec: LoadedSpec,
    vocab: Sequence[VocabRecord] | None = None,
) -> FilledGrammarOutput:
    """Validate filled grammar output against filled-grammar.schema.json and semantic rules.

    Args:
        filled_data: Raw filled-grammar dictionary or :class:`FilledGrammarOutput` model.
        spec: Loaded contract bundle from ``spec/``.
        vocab: Optional normalized vocab records used to verify pool and
            ``lexeme_id`` references.

    Returns:
        Validated :class:`FilledGrammarOutput` model.

    Raises:
        ValidationIssueError: If JSON Schema validation or any semantic
            referential/bundle check fails.
    """
    payload = (
        filled_data.model_dump(exclude_none=True)
        if isinstance(filled_data, FilledGrammarOutput)
        else filled_data
    )
    try:
        jsonschema.validate(instance=payload, schema=spec.schemas["filled-grammar"])
    except jsonschema.ValidationError as exc:
        raise ValidationIssueError(
            f"Filled grammar JSON schema validation failed: {exc.message}"
        ) from exc

    output = (
        filled_data
        if isinstance(filled_data, FilledGrammarOutput)
        else FilledGrammarOutput.model_validate(payload)
    )

    if output.spec_version != spec.spec_version:
        raise ValidationIssueError(
            f"Filled output spec_version {output.spec_version!r} != {spec.spec_version!r}"
        )

    vocab_ids: set[str] | None = {v.id for v in vocab} if vocab is not None else None
    _validate_vocab_pools(output.vocab_pools, vocab_ids)

    template_levels = {t.id: t.jlpt_level for t in output.templates}
    forms_by_id: dict[str, ExpandedGrammarForm] = {}
    for form in output.forms:
        if form.id in forms_by_id:
            raise ValidationIssueError(f"Duplicate form id {form.id!r}")
        forms_by_id[form.id] = form

    _validate_grammar_pools(output.grammar_pools, forms_by_id, template_levels, spec)
    for form in output.forms:
        _validate_form(form, output, template_levels, vocab_ids, spec)

    return output
