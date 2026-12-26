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


def fail(msg: str) -> None:
    print(f"ERROR: {msg}", file=sys.stderr)
    raise SystemExit(1)


def load_yaml(path: Path) -> Any:
    try:
        with path.open("r", encoding="utf-8") as f:
            return yaml.safe_load(f)
    except Exception as exc:
        fail(f"Failed to parse YAML {path.relative_to(SPEC_DIR)}: {exc}")


def load_json(path: Path) -> Any:
    try:
        with path.open("r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as exc:
        fail(f"Failed to parse JSON {path.relative_to(SPEC_DIR)}: {exc}")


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


def check_templates_example(forms_spec: Dict[str, Any]) -> None:
    schema = load_json(SPEC_DIR / "schemas/grammar-template.schema.json")
    templates = load_json(SPEC_DIR / "examples/n5-templates.json")

    if jsonschema is not None:
        jsonschema.validate(instance=templates, schema=schema)

    seen_ids: Set[str] = set()
    for tmpl in templates:
        tid = tmpl["id"]
        if tid in seen_ids:
            fail(f"Duplicate template id {tid!r}")
        seen_ids.add(tid)

        slot_ids: Set[str] = set()
        for slot in tmpl["slots"]:
            sid = slot["id"]
            if sid in slot_ids:
                fail(f"Duplicate slot id {sid!r} in template {tid!r}")
            slot_ids.add(sid)

            role = slot["role"]
            if role in ("Noun", "Verb", "Adjective", "Adverb"):
                if ("form" in slot) == ("forms" in slot):
                    fail(f"Slot {tid}.{sid} must set exactly one of form or forms")
                bundles = expand_slot_bundles(forms_spec, role, slot)
                if not bundles:
                    fail(f"Slot {tid}.{sid} expanded to zero bundles")
            elif role == "Particle":
                if "surface" not in slot:
                    fail(f"Particle slot {tid}.{sid} missing surface")
            elif role == "Fixed":
                if "surface" in slot and "lexeme" in slot:
                    fail(f"Fixed slot {tid}.{sid} cannot have both surface and lexeme")
                if "lexeme" in slot:
                    lex = slot["lexeme"]
                    if isinstance(lex, str):
                        if ":" not in lex:
                            fail(f"Invalid lexeme ref {lex!r} in {tid}.{sid}")
                        # Infer role for lexeme check from class prefix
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
                        lex_role = lex["role"]
                    expand_slot_bundles(forms_spec, lex_role, slot)
            else:
                fail(f"Unknown slot role {role!r} in {tid}.{sid}")

        res = tmpl["result"]
        if "follows" in res:
            if res["follows"] not in slot_ids:
                fail(
                    f"Template {tid} result.follows={res['follows']!r} not in slots"
                )
        else:
            resolve_alias_expr(forms_spec, res["role"], res["form"])

    mode = "jsonschema + semantic" if jsonschema is not None else "semantic"
    print(f"OK: n5-templates.json validated ({len(templates)} templates, {mode})")


def check_filled_example(forms_spec: Dict[str, Any]) -> None:
    schema = load_json(SPEC_DIR / "schemas/filled-grammar.schema.json")
    filled = load_json(SPEC_DIR / "examples/filled-grammar-sample.json")

    if jsonschema is not None:
        jsonschema.validate(instance=filled, schema=schema)

    pools = filled["pools"]
    vocab_pools = filled.get("vocab_pools", {})
    grammar_pools = filled.get("grammar_pools")
    template_ids = {t["id"] for t in filled["templates"]}
    form_ids = {f["id"] for f in filled["forms"]}

    if grammar_pools is not None:
        for gp_key, gp in grammar_pools.items():
            if gp["id"] != gp_key:
                fail(f"Grammar pool key {gp_key!r} != id {gp['id']!r}")
            parse_bundle_id(forms_spec, gp["role"], gp["bundle_id"])
            for cand in gp["form_ids"]:
                if cand not in form_ids:
                    fail(f"Grammar pool {gp_key!r} references unknown form {cand!r}")

    for form in filled["forms"]:
        fid = form["id"]
        if form["template_id"] not in template_ids:
            fail(f"Form {fid} references unknown template_id {form['template_id']}")
        slot_ids: Set[str] = set()
        for slot in form["slots"]:
            slot_ids.add(slot["id"])
            if "pool" in slot and slot["pool"] not in pools:
                fail(f"Form {fid} slot {slot['id']} references unknown pool {slot['pool']}")
            if "vocab_pool_id" in slot and slot["vocab_pool_id"] not in vocab_pools:
                fail(
                    f"Form {fid} slot {slot['id']} references unknown vocab_pool_id {slot['vocab_pool_id']}"
                )
            if "grammar_pool_id" in slot:
                gp_id = slot["grammar_pool_id"]
                if grammar_pools is None or gp_id not in grammar_pools:
                    fail(
                        f"Form {fid} slot {slot['id']} references unknown grammar_pool_id {gp_id!r}"
                    )
                gp = grammar_pools[gp_id]
                if gp["role"] != slot["role"]:
                    fail(
                        f"Form {fid} slot {slot['id']} role {slot['role']!r} != grammar pool role {gp['role']!r}"
                    )
                if gp["bundle_id"] != slot.get("bundle_id"):
                    fail(
                        f"Form {fid} slot {slot['id']} bundle_id {slot.get('bundle_id')!r} != grammar pool bundle_id {gp['bundle_id']!r}"
                    )
            if "features" in slot:
                expected_bid = compute_bundle_id(forms_spec, slot["features"])
                if slot.get("bundle_id") != expected_bid:
                    fail(
                        f"Form {fid} slot {slot['id']} bundle_id={slot.get('bundle_id')} != {expected_bid}"
                    )
            for cand in slot.get("grammar_candidates", []):
                if cand not in form_ids:
                    fail(f"Form {fid} slot {slot['id']} references unknown candidate {cand}")
        res = form["result"]
        if "head" in res and res["head"] not in slot_ids:
            fail(f"Form {fid} result.head={res['head']} not in slot IDs")
        expected_res_bid = compute_bundle_id(forms_spec, res["features"])
        if res["bundle_id"] != expected_res_bid:
            fail(f"Form {fid} result.bundle_id={res['bundle_id']} != {expected_res_bid}")

    print(f"OK: filled-grammar-sample.json validated ({len(filled['forms'])} forms)")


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
    check_templates_example(forms_spec)
    check_filled_example(forms_spec)
    check_conjugation_golden(forms_spec)
    check_openapi()
    if jsonschema is None:
        print("NOTE: python 'jsonschema' package not installed; JSON Schema checks skipped locally (enforced in CI).")
    print("ALL SPEC CHECKS PASSED")


if __name__ == "__main__":
    main()
