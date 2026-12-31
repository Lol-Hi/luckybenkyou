#!/usr/bin/env python3
"""Validate all LuckyBenkyou contracts in spec/ (Python 3.9+ compatible)."""

from __future__ import annotations

import csv
import itertools
import json
from pathlib import Path
import re
import sys
from typing import Any, Dict, List, Optional, Set, Tuple

import yaml

try:
    import jsonschema  # type: ignore
except ImportError:
    jsonschema = None

SPEC_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = SPEC_DIR.parent


def _display_path(path: Path) -> str:
    """Return path relative to REPO_ROOT when possible."""
    try:
        return str(path.relative_to(REPO_ROOT))
    except ValueError:
        return str(path)


def fail(msg: str) -> None:
    print(f"ERROR: {msg}", file=sys.stderr)
    raise SystemExit(1)


def load_yaml(path: Path) -> Any:
    try:
        with path.open("r", encoding="utf-8") as f:
            return yaml.safe_load(f)
    except Exception as exc:
        fail(f"Failed to parse YAML {_display_path(path)}: {exc}")


def load_json(path: Path) -> Any:
    try:
        with path.open("r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as exc:
        fail(f"Failed to parse JSON {_display_path(path)}: {exc}")


def check_syntax_all() -> None:
    for p in sorted(SPEC_DIR.rglob("*.yaml")) + sorted(SPEC_DIR.rglob("*.yml")):
        load_yaml(p)
    for p in sorted(SPEC_DIR.rglob("*.json")):
        load_json(p)
    print("OK: all YAML and JSON files parse cleanly")


def compute_bundle_id(forms_spec: Dict[str, Any], bundle: Dict[str, str]) -> str:
    features_meta = forms_spec["features"]
    parts: List[str] = []
    for feat in forms_spec["bundle_id_order"]:
        if feat in bundle:
            val = bundle[feat]
            tokens = features_meta[feat]["id_tokens"]
            if val not in tokens:
                fail(f"Missing id_token for {feat}={val}")
            parts.append(tokens[val])
    return ".".join(parts)


def resolve_alias_expr(
    forms_spec: Dict[str, Any], role: str, expr: str
) -> Dict[str, str]:
    aliases = forms_spec["aliases"]
    merged: Dict[str, str] = {}
    for token in expr.split("+"):
        token = token.strip()
        if token not in aliases:
            fail(f"Unknown form alias {token!r} in {expr!r}")
        entry = aliases[token]
        allowed_roles = entry.get("roles")
        if allowed_roles is not None and role not in allowed_roles:
            fail(f"Alias {token!r} is not valid for role {role!r}")
        merged.update(entry["features"])

    shape = merged.get("shape")
    if not shape:
        fail(f"Alias expression {expr!r} for role {role!r} did not resolve a shape")
    role_shapes = forms_spec["role_shapes"].get(role, {})
    if shape not in role_shapes:
        fail(f"Shape {shape!r} is not allowed for role {role!r}")

    shape_spec = role_shapes[shape]
    applicable: List[str] = shape_spec["applicable"]
    for key in merged:
        if key != "shape" and key not in applicable:
            fail(
                f"Feature {key!r} from {expr!r} is not applicable to ({role}, {shape})"
            )

    bundle = {"shape": shape}
    for feat in applicable:
        bundle[feat] = merged.get(feat, shape_spec["defaults"][feat])
    return bundle


def expand_slot_bundles(
    forms_spec: Dict[str, Any], role: str, slot: Dict[str, Any]
) -> List[Dict[str, str]]:
    exprs = [slot["form"]] if "form" in slot else slot["forms"]
    base_bundles = [resolve_alias_expr(forms_spec, role, e) for e in exprs]
    vary = slot.get("vary")
    if not vary:
        return base_bundles

    features_meta = forms_spec["features"]
    role_shapes = forms_spec["role_shapes"][role]
    expanded: List[Dict[str, str]] = []
    for base in base_bundles:
        shape = base["shape"]
        applicable = set(role_shapes[shape]["applicable"])
        if isinstance(vary, list):
            vary_map: Dict[str, List[str]] = {}
            for feat in vary:
                if feat not in applicable:
                    fail(f"vary feature {feat!r} not applicable to ({role}, {shape})")
                vary_map[feat] = list(features_meta[feat]["v1_supported"])
        else:
            vary_map = vary
            for feat, vals in vary_map.items():
                if feat not in applicable:
                    fail(f"vary feature {feat!r} not applicable to ({role}, {shape})")
                supported = set(features_meta[feat]["v1_supported"])
                for v in vals:
                    if v not in supported:
                        fail(f"vary value {feat}={v!r} is not v1_supported")

        keys = list(vary_map.keys())
        for combo in itertools.product(*(vary_map[k] for k in keys)):
            b = dict(base)
            for k, val in zip(keys, combo):
                b[k] = val
            expanded.append(b)
    return expanded


def check_forms_yaml() -> Dict[str, Any]:
    forms_spec = load_yaml(SPEC_DIR / "forms.yaml")
    features = forms_spec["features"]

    for feat in forms_spec["bundle_id_order"]:
        if feat not in features:
            fail(f"bundle_id_order references unknown feature {feat!r}")

    for role, shapes in forms_spec["role_shapes"].items():
        if role not in forms_spec["roles"]["inflectable"]:
            fail(f"Unknown inflectable role {role!r} in role_shapes")
        for shape, cfg in shapes.items():
            if shape not in features["shape"]["v1_supported"]:
                fail(f"Role {role!r} uses non-v1 shape {shape!r}")
            for feat in cfg["applicable"]:
                if feat not in features:
                    fail(f"Unknown feature {feat!r} in {role}.{shape}")
                default_val = cfg["defaults"].get(feat)
                if default_val not in features[feat]["v1_supported"]:
                    fail(
                        f"Invalid default {feat}={default_val!r} in {role}.{shape}"
                    )

    for alias_name, alias_cfg in forms_spec["aliases"].items():
        for feat, val in alias_cfg["features"].items():
            if feat not in features:
                fail(f"Alias {alias_name!r} uses unknown feature {feat!r}")
            allowed_vals = set(features[feat]["v1_supported"])
            if val not in allowed_vals:
                fail(f"Alias {alias_name!r} uses unsupported value {feat}={val!r}")

    print("OK: forms.yaml is internally consistent")
    return forms_spec


TEMPLATE_EXAMPLE_FILES = (
    "examples/n5-templates.json",
    "examples/semantic-templates.json",
)
FILLED_EXAMPLE_FILES = (
    "examples/filled-grammar-sample.json",
    "examples/collocation-filled-sample.json",
)
VALIDATED_EXAMPLE_FILES = {
    "examples/n5-templates.json",
    "examples/semantic-templates.json",
    "examples/filled-grammar-sample.json",
    "examples/collocation-filled-sample.json",
    "examples/vocab-sample.json",
}
_TAG_NAME_RE = re.compile(r"^[a-z][a-z0-9_]*$")
_VOCAB_ID_SUFFIX_BY_ROLE = {
    "Noun": "noun",
    "Verb": "verb",
    "Adjective": "adj",
    "Adverb": "adv",
}
_NOUN_SUBTYPES = {"n", "n-pref", "n-suf", "num", "pn"}
_JLPT_LEVELS = {"N5", "N4", "N3", "N2", "N1"}
_JLPT_RANK = {"N5": 1, "N4": 2, "N3": 3, "N2": 4, "N1": 5}


def _check_semantic_tags_list(
    tags: Any, valid_tags: Set[str], ctx: str, *, allow_empty: bool
) -> None:
    if not isinstance(tags, list):
        fail(f"{ctx}.semantic_tags must be a list")
    if not allow_empty and not tags:
        fail(f"{ctx}.semantic_tags must be non-empty")
    seen: Set[str] = set()
    for tag in tags:
        if not isinstance(tag, str) or tag not in valid_tags:
            fail(f"{ctx}.semantic_tags contains unknown tag {tag!r}")
        if tag in seen:
            fail(f"{ctx}.semantic_tags contains duplicate tag {tag!r}")
        seen.add(tag)


def check_semantic_tags() -> Set[str]:
    spec_doc = load_yaml(SPEC_DIR / "semantic-tags.yaml")
    if not isinstance(spec_doc, dict):
        fail("semantic-tags.yaml must be a mapping")
    if not isinstance(spec_doc.get("spec_version"), str) or not spec_doc["spec_version"]:
        fail("semantic-tags.yaml must define a non-empty string spec_version")
    expected_axes = ["animacy", "category", "narrow"]
    if spec_doc.get("axes") != expected_axes:
        fail(f"semantic-tags.yaml axes must be {expected_axes!r}")
    if spec_doc.get("match_semantics") != "any_of":
        fail("semantic-tags.yaml match_semantics must be 'any_of'")

    tags = spec_doc.get("tags")
    if not isinstance(tags, dict) or not tags:
        fail("semantic-tags.yaml tags must be a non-empty mapping")

    axes_set = set(expected_axes)
    animacy_tags: Set[str] = set()
    for tag_name, cfg in tags.items():
        if not isinstance(tag_name, str) or not _TAG_NAME_RE.match(tag_name):
            fail(f"Invalid semantic tag name {tag_name!r}")
        if not isinstance(cfg, dict):
            fail(f"Semantic tag {tag_name!r} entry must be a mapping")
        axis = cfg.get("axis")
        if axis not in axes_set:
            fail(f"Semantic tag {tag_name!r} has invalid axis {axis!r}")
        if axis == "animacy":
            animacy_tags.add(tag_name)
        desc = cfg.get("description")
        if not isinstance(desc, str) or not desc.strip():
            fail(f"Semantic tag {tag_name!r} must have a non-empty description")
        examples = cfg.get("examples")
        if (
            not isinstance(examples, list)
            or not examples
            or any(not isinstance(ex, str) or not ex.strip() for ex in examples)
        ):
            fail(f"Semantic tag {tag_name!r} must have non-empty string examples")
        implies = cfg.get("implies", [])
        if not isinstance(implies, list) or len(implies) != len(set(implies)):
            fail(f"Semantic tag {tag_name!r} implies must be a list without duplicates")
        for target in implies:
            if target == tag_name:
                fail(f"Semantic tag {tag_name!r} cannot imply itself")
            if target not in tags:
                fail(f"Semantic tag {tag_name!r} implies unknown tag {target!r}")

    if animacy_tags != {"animate", "inanimate"}:
        fail(
            f"semantic-tags.yaml animacy axis must contain exactly {{'animate', 'inanimate'}}, got {sorted(animacy_tags)!r}"
        )

    # DFS cycle detection over implies graph
    visiting: Set[str] = set()
    visited: Set[str] = set()

    def _visit(node: str) -> None:
        if node in visiting:
            fail(f"Cycle detected in semantic-tags.yaml implies graph involving {node!r}")
        if node in visited:
            return
        visiting.add(node)
        for nxt in tags[node].get("implies", []):
            _visit(nxt)
        visiting.remove(node)
        visited.add(node)

    for tag_name in tags:
        _visit(tag_name)

    tag_set = set(tags.keys())
    for schema_rel in (
        "schemas/grammar-template.schema.json",
        "schemas/vocab.schema.json",
    ):
        schema_doc = load_json(SPEC_DIR / schema_rel)
        enum_list = schema_doc.get("$defs", {}).get("SemanticTag", {}).get("enum")
        if not isinstance(enum_list, list) or len(enum_list) != len(set(enum_list)):
            fail(f"{schema_rel} $defs.SemanticTag.enum must be a unique list")
        if set(enum_list) != tag_set:
            missing = sorted(tag_set - set(enum_list))
            extra = sorted(set(enum_list) - tag_set)
            fail(
                f"{schema_rel} SemanticTag enum drifted from semantic-tags.yaml "
                f"(missing={missing}, extra={extra})"
            )

    print(f"OK: semantic-tags.yaml validated ({len(tag_set)} tags, synced with schemas)")
    return tag_set


def _load_collocation_args(schema: Dict[str, Any]) -> Set[str]:
    """Extract and validate CollocationArg enum values from the template schema."""
    colloc_arg_enum = schema.get("$defs", {}).get("CollocationArg", {}).get("enum")
    if (
        not isinstance(colloc_arg_enum, list)
        or not colloc_arg_enum
        or len(colloc_arg_enum) != len(set(colloc_arg_enum))
        or any(not isinstance(a, str) or not a for a in colloc_arg_enum)
    ):
        fail("grammar-template.schema.json $defs.CollocationArg.enum must be a non-empty unique string list")
    return set(colloc_arg_enum)


def _validate_templates_semantic(
    templates: Any,
    rel_path: str,
    forms_spec: Dict[str, Any],
    valid_tags: Set[str],
    supported_classes: Set[str],
    valid_collocation_args: Set[str],
    seen_ids: Optional[Set[str]] = None,
) -> int:
    """Validate template semantic constraints; raise ValueError on contract violations."""
    if not isinstance(templates, list):
        raise ValueError(f"Expected JSON array in {rel_path}")

    tracked_ids = seen_ids if seen_ids is not None else set()
    for tmpl in templates:
        tid = tmpl["id"]
        if tid in tracked_ids:
            raise ValueError(f"Duplicate template id {tid!r} in {rel_path}")
        tracked_ids.add(tid)

        slot_ids: Set[str] = set()
        slots_by_id: Dict[str, Dict[str, Any]] = {}
        for slot in tmpl["slots"]:
            sid = slot["id"]
            if sid in slot_ids:
                raise ValueError(f"Duplicate slot id {sid!r} in template {tid!r}")
            slot_ids.add(sid)
            slots_by_id[sid] = slot

            role = slot["role"]
            if role != "Noun" and "semantic_tags" in slot:
                raise ValueError(f"Slot {tid}.{sid} ({role}) cannot define semantic_tags")
            if role != "Noun" and "collocates_with" in slot:
                raise ValueError(f"Slot {tid}.{sid} ({role}) cannot define collocates_with")

            if role in ("Noun", "Verb", "Adjective", "Adverb"):
                if ("form" in slot) == ("forms" in slot):
                    raise ValueError(f"Slot {tid}.{sid} must set exactly one of form or forms")
                if "allow_nesting" in slot and not isinstance(slot["allow_nesting"], bool):
                    raise ValueError(f"Slot {tid}.{sid} allow_nesting must be boolean")
                if role == "Noun":
                    if "semantic_tags" not in slot and "collocates_with" not in slot:
                        raise ValueError(
                            f"NounSlot {tid}.{sid} in {rel_path} must define semantic_tags or collocates_with"
                        )
                    if "semantic_tags" in slot:
                        _check_semantic_tags_list(
                            slot["semantic_tags"],
                            valid_tags,
                            f"{tid}.{sid}",
                            allow_empty=False,
                        )
                bundles = expand_slot_bundles(forms_spec, role, slot)
                if not bundles:
                    raise ValueError(f"Slot {tid}.{sid} expanded to zero bundles")
            elif role == "Particle":
                if "allow_nesting" in slot:
                    raise ValueError(f"Slot {tid}.{sid} ({role}) cannot define allow_nesting")
                if "surface" not in slot:
                    raise ValueError(f"Particle slot {tid}.{sid} missing surface")
            elif role == "Fixed":
                if "allow_nesting" in slot:
                    raise ValueError(f"Slot {tid}.{sid} ({role}) cannot define allow_nesting")
                if "surface" in slot and "lexeme" in slot:
                    raise ValueError(f"Fixed slot {tid}.{sid} cannot have both surface and lexeme")
                if "lexeme" in slot:
                    lex = slot["lexeme"]
                    if isinstance(lex, str):
                        if ":" not in lex:
                            raise ValueError(f"Invalid lexeme ref {lex!r} in {tid}.{sid}")
                        cc = lex.split(":", 1)[1]
                        if cc.startswith("adj-"):
                            lex_role = "Adjective"
                        elif cc.startswith("v"):
                            lex_role = "Verb"
                        elif cc.startswith("adv"):
                            lex_role = "Adverb"
                        else:
                            lex_role = "Noun"
                    else:
                        cc = lex["conj_class"]
                        lex_role = lex["role"]
                    if cc not in supported_classes:
                        raise ValueError(
                            f"Fixed lexeme {tid}.{sid} uses unsupported conj_class {cc!r}"
                        )
                    expand_slot_bundles(forms_spec, lex_role, slot)
            else:
                raise ValueError(f"Unknown slot role {role!r} in {tid}.{sid}")

        # Second pass: validate collocates_with regardless of slot order (e.g. SOV).
        for slot in tmpl["slots"]:
            if "collocates_with" not in slot:
                continue
            sid = slot["id"]
            cw = slot["collocates_with"]
            if not isinstance(cw, dict) or set(cw.keys()) != {"slot", "arg"}:
                raise ValueError(f"Slot {tid}.{sid} collocates_with must have exact keys {{'slot', 'arg'}}")
            target_id = cw["slot"]
            arg = cw["arg"]
            if not isinstance(arg, str) or arg not in valid_collocation_args:
                raise ValueError(
                    f"Slot {tid}.{sid} collocates_with.arg {arg!r} not in {sorted(valid_collocation_args)}"
                )
            if not isinstance(target_id, str) or not target_id:
                raise ValueError(f"Slot {tid}.{sid} collocates_with.slot must be a non-empty string")
            if target_id == sid:
                raise ValueError(f"Slot {tid}.{sid} cannot collocate with itself")
            target = slots_by_id.get(target_id)
            if target is None:
                raise ValueError(f"Slot {tid}.{sid} collocates_with unknown slot {target_id!r}")
            if target["role"] != "Verb":
                raise ValueError(
                    f"Slot {tid}.{sid} collocates_with target {target_id!r} must have role 'Verb', got {target['role']!r}"
                )
            if target.get("allow_nesting") is not False:
                raise ValueError(
                    f"Slot {tid}.{sid} collocates_with target {target_id!r} must set allow_nesting=false"
                )

        res = tmpl["result"]
        if "follows" in res:
            if "semantic_tags" in res:
                raise ValueError(f"Template {tid} FollowResult cannot define semantic_tags")
            if res["follows"] not in slot_ids:
                raise ValueError(
                    f"Template {tid} result.follows={res['follows']!r} not in slots"
                )
        else:
            if res.get("role") == "Noun" and "semantic_tags" not in res:
                raise ValueError(
                    f"Template {tid} ExplicitResult with role == 'Noun' must define semantic_tags"
                )
            if "semantic_tags" in res:
                if res.get("role") != "Noun":
                    raise ValueError(
                        f"Template {tid} ExplicitResult.semantic_tags requires role == 'Noun'"
                    )
                _check_semantic_tags_list(
                    res["semantic_tags"],
                    valid_tags,
                    f"{tid}.result",
                    allow_empty=False,
                )
            resolve_alias_expr(forms_spec, res["role"], res["form"])

    return len(templates)


def _validate_templates_list(
    templates: Any,
    rel_path: str,
    schema: Dict[str, Any],
    forms_spec: Dict[str, Any],
    valid_tags: Set[str],
    supported_classes: Set[str],
    valid_collocation_args: Set[str],
    seen_ids: Optional[Set[str]] = None,
) -> int:
    """Validate a template list against JSON Schema and semantic rules."""
    if jsonschema is not None:
        jsonschema.validate(instance=templates, schema=schema)
    try:
        return _validate_templates_semantic(
            templates,
            rel_path,
            forms_spec,
            valid_tags,
            supported_classes,
            valid_collocation_args,
            seen_ids=seen_ids,
        )
    except ValueError as exc:
        fail(str(exc))
    return 0  # unreachable


def check_templates_example(
    forms_spec: Dict[str, Any],
    valid_tags: Set[str],
    supported_classes: Set[str],
) -> None:
    schema = load_json(SPEC_DIR / "schemas/grammar-template.schema.json")
    valid_collocation_args = _load_collocation_args(schema)
    mode = "jsonschema + semantic" if jsonschema is not None else "semantic"

    for rel_path in TEMPLATE_EXAMPLE_FILES:
        templates = load_json(SPEC_DIR / rel_path)
        count = _validate_templates_list(
            templates,
            rel_path,
            schema,
            forms_spec,
            valid_tags,
            supported_classes,
            valid_collocation_args,
        )
        print(f"OK: {rel_path} validated ({count} templates, {mode})")


def check_live_templates(
    forms_spec: Dict[str, Any],
    valid_tags: Set[str],
    supported_classes: Set[str],
) -> None:
    """Validate live grammar templates under data-pipeline/templates/grammar/."""
    data_pipeline_dir = REPO_ROOT / "data-pipeline"
    if not data_pipeline_dir.is_dir():
        return

    grammar_dir = data_pipeline_dir / "templates" / "grammar"
    if not grammar_dir.is_dir():
        fail(f"Expected live grammar templates directory at {_display_path(grammar_dir)}")

    files = sorted(grammar_dir.rglob("*.json"))
    if not files:
        fail(f"No live grammar template JSON files found under {_display_path(grammar_dir)}")

    schema = load_json(SPEC_DIR / "schemas/grammar-template.schema.json")
    valid_collocation_args = _load_collocation_args(schema)
    mode = "jsonschema + semantic" if jsonschema is not None else "semantic"
    seen_ids: Set[str] = set()

    for path in files:
        rel_path = _display_path(path)
        templates = load_json(path)
        count = _validate_templates_list(
            templates,
            rel_path,
            schema,
            forms_spec,
            valid_tags,
            supported_classes,
            valid_collocation_args,
            seen_ids=seen_ids,
        )
        print(f"OK: {rel_path} validated ({count} templates, {mode})")


def check_strict_template_rejections(
    forms_spec: Dict[str, Any],
    valid_tags: Set[str],
    supported_classes: Set[str],
) -> None:
    """Verify JSON Schema and semantic fallback both reject invalid template semantics."""
    schema = load_json(SPEC_DIR / "schemas/grammar-template.schema.json")
    valid_collocation_args = _load_collocation_args(schema)

    negative_cases: List[Tuple[str, Dict[str, Any]]] = [
        (
            "noun_slot_missing_semantics",
            {
                "id": "neg-noun-slot",
                "written": "N1は",
                "jlpt_level": "N5",
                "topics": ["particles"],
                "description": "Invalid untagged NounSlot.",
                "slots": [
                    {"id": "n1", "role": "Noun", "valid_subtypes": ["n"], "form": "bare"},
                    {"id": "ha", "role": "Particle", "surface": "は", "reading": "は"},
                ],
                "result": {"role": "Verb", "form": "plain"},
            },
        ),
        (
            "noun_result_missing_semantic_tags",
            {
                "id": "neg-noun-result",
                "written": "V1の",
                "jlpt_level": "N5",
                "topics": ["particles"],
                "description": "Invalid Noun ExplicitResult without semantic_tags.",
                "slots": [
                    {"id": "v1", "role": "Verb", "transitivity": "vi", "form": "plain"},
                    {"id": "no", "role": "Particle", "surface": "の", "reading": "の"},
                ],
                "result": {"role": "Noun", "form": "bare"},
            },
        ),
        (
            "non_noun_result_with_semantic_tags",
            {
                "id": "neg-verb-result",
                "written": "N1はV1",
                "jlpt_level": "N5",
                "topics": ["particles"],
                "description": "Invalid Verb ExplicitResult carrying semantic_tags.",
                "slots": [
                    {
                        "id": "n1",
                        "role": "Noun",
                        "valid_subtypes": ["n"],
                        "semantic_tags": ["person"],
                        "form": "bare",
                    },
                    {"id": "ha", "role": "Particle", "surface": "は", "reading": "は"},
                ],
                "result": {"role": "Verb", "form": "plain", "semantic_tags": ["person"]},
            },
        ),
    ]

    for case_name, tmpl in negative_cases:
        if jsonschema is not None:
            try:
                jsonschema.validate(instance=[tmpl], schema=schema)
            except jsonschema.ValidationError:
                pass
            else:
                fail(f"Negative check {case_name!r} unexpectedly passed jsonschema validation")

        try:
            _validate_templates_semantic(
                [tmpl],
                f"<negative:{case_name}>",
                forms_spec,
                valid_tags,
                supported_classes,
                valid_collocation_args,
            )
        except ValueError:
            pass
        else:
            fail(f"Negative check {case_name!r} unexpectedly passed semantic validation")

    mode = "jsonschema + semantic" if jsonschema is not None else "semantic"
    print(f"OK: strict grammar-template negative checks passed ({len(negative_cases)} cases, {mode})")


def check_vocab_example(valid_tags: Set[str], supported_classes: Set[str]) -> None:
    schema = load_json(SPEC_DIR / "schemas/vocab.schema.json")
    records = load_json(SPEC_DIR / "examples/vocab-sample.json")

    if jsonschema is not None:
        jsonschema.validate(instance=records, schema=schema)

    if not isinstance(records, list) or not records:
        fail("examples/vocab-sample.json must be a non-empty array")

    seen_ids: Set[str] = set()
    for idx, rec in enumerate(records):
        if not isinstance(rec, dict):
            fail(f"vocab-sample[{idx}] must be an object")
        role = rec.get("role")
        if role not in _VOCAB_ID_SUFFIX_BY_ROLE:
            fail(f"vocab-sample[{idx}] has invalid role {role!r}")

        vid = rec.get("id")
        expected_suffix = _VOCAB_ID_SUFFIX_BY_ROLE[role]
        id_re = re.compile(rf"^[a-zA-Z0-9_-]+:{expected_suffix}(#[a-z0-9_-]+)?$")
        if not isinstance(vid, str) or not id_re.match(vid):
            fail(f"vocab-sample[{idx}] id {vid!r} invalid for role {role!r}")
        if vid in seen_ids:
            fail(f"Duplicate vocab id {vid!r} in vocab-sample.json")
        seen_ids.add(vid)

        jmdict_id = rec.get("jmdict_id")
        if not isinstance(jmdict_id, int) or isinstance(jmdict_id, bool) or jmdict_id < 1:
            fail(f"vocab-sample[{idx}] ({vid}) jmdict_id must be integer >= 1")

        for req_str in ("openjlpt_id", "word", "reading", "romaji"):
            val = rec.get(req_str)
            if not isinstance(val, str) or not val:
                fail(f"vocab-sample[{idx}] ({vid}) missing non-empty {req_str}")

        meanings = rec.get("meanings")
        if (
            not isinstance(meanings, list)
            or not meanings
            or any(not isinstance(m, str) or not m for m in meanings)
        ):
            fail(f"vocab-sample[{idx}] ({vid}) meanings must be non-empty list of strings")

        if rec.get("jlpt_level") not in _JLPT_LEVELS:
            fail(f"vocab-sample[{idx}] ({vid}) invalid jlpt_level {rec.get('jlpt_level')!r}")

        cc = rec.get("conj_class")
        if not isinstance(cc, str) or cc not in supported_classes:
            fail(f"vocab-sample[{idx}] ({vid}) unsupported conj_class {cc!r}")

        if role == "Noun":
            if cc != "n":
                fail(f"vocab-sample[{idx}] ({vid}) Noun conj_class must be 'n', got {cc!r}")
            subtypes = rec.get("noun_subtypes")
            if (
                not isinstance(subtypes, list)
                or not subtypes
                or len(subtypes) != len(set(subtypes))
                or any(s not in _NOUN_SUBTYPES for s in subtypes)
            ):
                fail(f"vocab-sample[{idx}] ({vid}) invalid noun_subtypes {subtypes!r}")
            if "semantic_tags" in rec:
                _check_semantic_tags_list(
                    rec["semantic_tags"], valid_tags, f"vocab-sample[{idx}]", allow_empty=True
                )
            for forbidden in ("is_transitive", "is_intransitive"):
                if forbidden in rec:
                    fail(f"vocab-sample[{idx}] ({vid}) Noun cannot define {forbidden}")
        elif role == "Verb":
            if not cc.startswith("v"):
                fail(f"vocab-sample[{idx}] ({vid}) Verb conj_class must start with 'v', got {cc!r}")
            for flag in ("is_transitive", "is_intransitive"):
                if not isinstance(rec.get(flag), bool):
                    fail(f"vocab-sample[{idx}] ({vid}) {flag} must be boolean")
            for forbidden in ("noun_subtypes", "semantic_tags"):
                if forbidden in rec:
                    fail(f"vocab-sample[{idx}] ({vid}) Verb cannot define {forbidden}")
        else:
            if role == "Adjective" and cc not in {"adj-i", "adj-ix", "adj-na"}:
                fail(f"vocab-sample[{idx}] ({vid}) invalid Adjective conj_class {cc!r}")
            if role == "Adverb" and cc not in {"adv", "adv-to"}:
                fail(f"vocab-sample[{idx}] ({vid}) invalid Adverb conj_class {cc!r}")
            for forbidden in ("noun_subtypes", "semantic_tags", "is_transitive", "is_intransitive"):
                if forbidden in rec:
                    fail(f"vocab-sample[{idx}] ({vid}) {role} cannot define {forbidden}")

    mode = "jsonschema + semantic" if jsonschema is not None else "semantic"
    print(f"OK: examples/vocab-sample.json validated ({len(records)} records, {mode})")


def check_examples_coverage() -> None:
    found = {
        p.relative_to(SPEC_DIR).as_posix()
        for p in sorted((SPEC_DIR / "examples").rglob("*.json"))
    }
    uncovered = sorted(found - VALIDATED_EXAMPLE_FILES)
    if uncovered:
        fail(f"Unvalidated example file(s) in spec/examples/: {uncovered}")
    missing = sorted(VALIDATED_EXAMPLE_FILES - found)
    if missing:
        fail(f"Expected example file(s) missing from spec/examples/: {missing}")
    print(f"OK: all {len(found)} spec/examples/*.json files are covered by validators")


def check_filled_example(forms_spec: Dict[str, Any]) -> None:
    schema = load_json(SPEC_DIR / "schemas/filled-grammar.schema.json")
    mode = "jsonschema + semantic" if jsonschema is not None else "semantic"

    for rel_path in FILLED_EXAMPLE_FILES:
        filled = load_json(SPEC_DIR / rel_path)

        if jsonschema is not None:
            jsonschema.validate(instance=filled, schema=schema)

        vocab_pools = filled["vocab_pools"]
        grammar_pools = filled["grammar_pools"]
        template_levels = {t["id"]: t["jlpt_level"] for t in filled["templates"]}
        template_ids = set(template_levels.keys())
        form_ids = {f["id"] for f in filled["forms"]}

        for vp_key, vp in vocab_pools.items():
            if vp["id"] != vp_key:
                fail(f"{rel_path}: Vocab pool key {vp_key!r} != id {vp['id']!r}")

        for gp_key, gp in grammar_pools.items():
            if gp["id"] != gp_key:
                fail(f"{rel_path}: Grammar pool key {gp_key!r} != id {gp['id']!r}")
            parse_bundle_id(forms_spec, gp["role"], gp["bundle_id"])
            for cand in gp["form_ids"]:
                if cand not in form_ids:
                    fail(f"{rel_path}: Grammar pool {gp_key!r} references unknown form {cand!r}")

        for form in filled["forms"]:
            fid = form["id"]
            tid = form["template_id"]
            if tid not in template_ids:
                fail(f"{rel_path}: Form {fid} references unknown template_id {tid}")
            slots_by_id: Dict[str, Dict[str, Any]] = {}
            for slot in form["slots"]:
                sid = slot["id"]
                slots_by_id[sid] = slot
                if "vocab_pool_id" in slot and slot["vocab_pool_id"] not in vocab_pools:
                    fail(
                        f"{rel_path}: Form {fid} slot {sid} references unknown vocab_pool_id {slot['vocab_pool_id']}"
                    )
                if "grammar_pool_id" in slot:
                    gp_id = slot["grammar_pool_id"]
                    if gp_id not in grammar_pools:
                        fail(
                            f"{rel_path}: Form {fid} slot {sid} references unknown grammar_pool_id {gp_id!r}"
                        )
                    gp = grammar_pools[gp_id]
                    if gp["role"] != slot["role"]:
                        fail(
                            f"{rel_path}: Form {fid} slot {sid} role {slot['role']!r} != grammar pool role {gp['role']!r}"
                        )
                    if gp["bundle_id"] != slot.get("bundle_id"):
                        fail(
                            f"{rel_path}: Form {fid} slot {sid} bundle_id {slot.get('bundle_id')!r} != grammar pool bundle_id {gp['bundle_id']!r}"
                        )
                if "features" in slot:
                    expected_bid = compute_bundle_id(forms_spec, slot["features"])
                    if slot.get("bundle_id") != expected_bid:
                        fail(
                            f"{rel_path}: Form {fid} slot {sid} bundle_id={slot.get('bundle_id')} != {expected_bid}"
                        )

            # Second pass: validate collocations regardless of slot order.
            for slot in form["slots"]:
                if "collocations" not in slot:
                    continue
                sid = slot["id"]
                if slot["role"] != "Noun":
                    fail(f"{rel_path}: Form {fid} slot {sid} collocations requires role 'Noun'")
                if "vocab_pool_id" in slot or "grammar_pool_id" in slot:
                    fail(f"{rel_path}: Form {fid} slot {sid} with collocations cannot set direct vocab_pool_id or grammar_pool_id")
                colloc = slot["collocations"]
                if not isinstance(colloc, dict) or set(colloc.keys()) != {"driver_slot", "by_vocab_id"}:
                    fail(f"{rel_path}: Form {fid} slot {sid} collocations must have exact keys {{'driver_slot', 'by_vocab_id'}}")
                driver_id = colloc["driver_slot"]
                if driver_id == sid or driver_id not in slots_by_id:
                    fail(f"{rel_path}: Form {fid} slot {sid} references invalid driver_slot {driver_id!r}")
                driver = slots_by_id[driver_id]
                if driver["role"] != "Verb":
                    fail(f"{rel_path}: Form {fid} slot {sid} driver_slot {driver_id!r} must be Verb")
                if "grammar_pool_id" in driver:
                    fail(f"{rel_path}: Form {fid} driver_slot {driver_id!r} cannot have grammar_pool_id")
                driver_vp_id = driver.get("vocab_pool_id")
                if not driver_vp_id or driver_vp_id not in vocab_pools:
                    fail(f"{rel_path}: Form {fid} driver_slot {driver_id!r} missing valid vocab_pool_id")

                by_vocab = colloc["by_vocab_id"]
                if not isinstance(by_vocab, dict) or not by_vocab:
                    fail(f"{rel_path}: Form {fid} slot {sid} by_vocab_id must be a non-empty object")
                driver_vocab_ids = set(vocab_pools[driver_vp_id]["vocab_ids"])
                if set(by_vocab.keys()) != driver_vocab_ids:
                    fail(
                        f"{rel_path}: Form {fid} slot {sid} by_vocab_id keys must exactly match driver vocab_pool {driver_vp_id!r}"
                    )

                form_level_rank = _JLPT_RANK[template_levels[tid]]
                for driver_vid, ref in by_vocab.items():
                    if not isinstance(driver_vid, str) or not driver_vid:
                        fail(f"{rel_path}: Form {fid} slot {sid} has empty driver_vocab_id")
                    if not isinstance(ref, dict) or not ref or not set(ref.keys()).issubset({"vocab_pool_id", "grammar_pool_id"}):
                        fail(f"{rel_path}: Form {fid} slot {sid} collocation entry for {driver_vid!r} must set vocab_pool_id and/or grammar_pool_id")
                    if "vocab_pool_id" in ref:
                        vp = vocab_pools.get(ref["vocab_pool_id"])
                        if vp is None or vp["role"] != "Noun":
                            fail(f"{rel_path}: Form {fid} slot {sid} collocation vocab_pool_id {ref['vocab_pool_id']!r} invalid or non-Noun")
                    if "grammar_pool_id" in ref:
                        gp = grammar_pools.get(ref["grammar_pool_id"])
                        if gp is None or gp["role"] != "Noun":
                            fail(f"{rel_path}: Form {fid} slot {sid} collocation grammar_pool_id {ref['grammar_pool_id']!r} invalid or non-Noun")
                        if gp["bundle_id"] != slot.get("bundle_id"):
                            fail(f"{rel_path}: Form {fid} slot {sid} collocation grammar_pool_id {gp['id']!r} bundle_id mismatch")
                        if _JLPT_RANK[gp["max_jlpt_level"]] > form_level_rank:
                            fail(f"{rel_path}: Form {fid} slot {sid} collocation grammar_pool_id {gp['id']!r} exceeds form JLPT level")

            res = form["result"]
            if "head" in res and res["head"] not in slots_by_id:
                fail(f"{rel_path}: Form {fid} result.head={res['head']} not in slot IDs")
            expected_res_bid = compute_bundle_id(forms_spec, res["features"])
            if res["bundle_id"] != expected_res_bid:
                fail(f"{rel_path}: Form {fid} result.bundle_id={res['bundle_id']} != {expected_res_bid}")

        print(f"OK: {rel_path} validated ({len(filled['forms'])} forms, {mode})")


def parse_bundle_id(forms_spec: Dict[str, Any], role: str, bundle_id: str) -> Dict[str, str]:
    parts = bundle_id.split(".")
    shape_token = parts[0]
    shape_rev = {
        v: k for k, v in forms_spec["features"]["shape"]["id_tokens"].items()
    }
    if shape_token not in shape_rev:
        fail(f"Unknown shape token {shape_token!r} in bundle_id {bundle_id!r}")
    shape = shape_rev[shape_token]
    applicable = forms_spec["role_shapes"][role][shape]["applicable"]
    if len(parts) != 1 + len(applicable):
        fail(
            f"Bundle {bundle_id!r} for ({role}, {shape}) expected {1 + len(applicable)} parts, got {len(parts)}"
        )
    bundle = {"shape": shape}
    for feat, val in zip(applicable, parts[1:]):
        bundle[feat] = val
    return bundle


def resolve_steps(
    steps_spec: Dict[str, Any], role: str, bundle: Dict[str, str]
) -> List[str]:
    shape = bundle["shape"]
    branches = steps_spec["role_shape_steps"][role][shape]
    for branch in branches:
        when = branch.get("when", {})
        if all(bundle.get(k) == v for k, v in when.items()):
            steps: List[str] = []
            for item in branch["steps"]:
                if "always" in item:
                    steps.append(item["always"])
                else:
                    cond = item["if"]
                    if all(bundle.get(k) == v for k, v in cond.items()):
                        steps.append(item["step"])
                    elif "else" in item:
                        steps.append(item["else"])
            return steps
    fail(f"No matching step branch for role={role!r}, bundle={bundle!r}")
    return []


def apply_rule_step(
    rules: Dict[str, Any], surface: str, reading: str, current_class: str, step: str
) -> Tuple[str, str, str]:
    class_rules = rules.get(current_class)
    if class_rules is None or step not in class_rules:
        fail(f"Missing conjugation rule for class={current_class!r}, step={step!r}")
    candidates = class_rules[step]
    chosen: Optional[Dict[str, Any]] = None
    for cand in candidates:
        suffix = cand.get("match_surface_suffix")
        if suffix is None or surface.endswith(suffix):
            chosen = cand
            break
    if chosen is None:
        fail(f"No matcher hit for surface={surface!r}, class={current_class!r}, step={step!r}")

    ss = chosen["strip_surface"]
    sr = chosen["strip_reading"]
    new_surface = (surface[:-ss] if ss else surface) + chosen["append_surface"]
    new_reading = (reading[:-sr] if sr else reading) + chosen["append_reading"]
    return new_surface, new_reading, chosen["to_class"]


def check_conjugation_golden(forms_spec: Dict[str, Any]) -> None:
    steps_spec = load_yaml(SPEC_DIR / "conjugation/steps.yaml")
    rules_spec = load_yaml(SPEC_DIR / "conjugation/rules.yaml")
    rules = rules_spec["rules"]
    supported_classes = set(rules_spec["supported_classes"])

    csv_files = sorted((SPEC_DIR / "conjugation/golden").glob("*.csv"))
    if not csv_files:
        fail("No golden CSV files found in spec/conjugation/golden/")

    total_rows = 0
    for csv_path in csv_files:
        with csv_path.open("r", encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            rows = list(reader)
        if not rows:
            fail(f"Golden CSV {csv_path.name} is empty")
        for idx, row in enumerate(rows, start=2):
            word = row["word"]
            reading = row["reading"]
            role = row["role"]
            conj_class = row["conj_class"]
            bundle_id = row["bundle_id"]
            expected_surface = row["surface"]
            expected_reading = row["reading_out"]

            if conj_class not in supported_classes:
                fail(f"{csv_path.name}:{idx}: unsupported conj_class {conj_class!r}")

            bundle = parse_bundle_id(forms_spec, role, bundle_id)
            steps = resolve_steps(steps_spec, role, bundle)

            cur_surface, cur_reading, cur_class = word, reading, conj_class
            for step in steps:
                cur_surface, cur_reading, cur_class = apply_rule_step(
                    rules, cur_surface, cur_reading, cur_class, step
                )

            if cur_surface != expected_surface or cur_reading != expected_reading:
                fail(
                    f"{csv_path.name}:{idx} ({word}, {conj_class}, {bundle_id}): "
                    f"got ({cur_surface}, {cur_reading}), expected ({expected_surface}, {expected_reading})"
                )
            total_rows += 1

    print(
        f"OK: {total_rows} golden conjugation rows passed across {len(csv_files)} CSV files"
    )


def resolve_json_pointer(doc: Any, ref: str) -> Any:
    if not ref.startswith("#/"):
        fail(f"Unsupported external or relative $ref: {ref!r}")
    node = doc
    for part in ref[2:].split("/"):
        part = part.replace("~1", "/").replace("~0", "~")
        if not isinstance(node, dict) or part not in node:
            fail(f"Unresolvable OpenAPI $ref: {ref!r}")
        node = node[part]
    return node


def walk_refs(doc: Any, node: Any) -> int:
    count = 0
    if isinstance(node, dict):
        if "$ref" in node:
            resolve_json_pointer(doc, node["$ref"])
            count += 1
        for v in node.values():
            count += walk_refs(doc, v)
    elif isinstance(node, list):
        for item in node:
            count += walk_refs(doc, item)
    return count


def check_openapi() -> None:
    doc = load_yaml(SPEC_DIR / "openapi/quiz-api.v1.yaml")
    if doc.get("openapi") != "3.0.3":
        fail(f"Expected openapi 3.0.3, got {doc.get('openapi')!r}")
    paths = doc.get("paths", {})
    for required_path in ("/v1/health", "/v1/meta", "/v1/quizzes"):
        if required_path not in paths:
            fail(f"Missing required OpenAPI path {required_path!r}")
    ref_count = walk_refs(doc, doc)
    print(f"OK: OpenAPI quiz-api.v1.yaml validated ({len(paths)} paths, {ref_count} $refs)")


def main() -> None:
    check_syntax_all()
    forms_spec = check_forms_yaml()
    rules_spec = load_yaml(SPEC_DIR / "conjugation/rules.yaml")
    supported_classes = set(rules_spec["supported_classes"])
    valid_tags = check_semantic_tags()
    check_templates_example(forms_spec, valid_tags, supported_classes)
    check_live_templates(forms_spec, valid_tags, supported_classes)
    check_strict_template_rejections(forms_spec, valid_tags, supported_classes)
    check_vocab_example(valid_tags, supported_classes)
    check_filled_example(forms_spec)
    check_examples_coverage()
    check_conjugation_golden(forms_spec)
    check_openapi()
    if jsonschema is None:
        print("NOTE: python 'jsonschema' package not installed; JSON Schema checks skipped locally (enforced in CI).")
    print("ALL SPEC CHECKS PASSED")


if __name__ == "__main__":
    main()
