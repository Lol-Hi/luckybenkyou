import json
from pathlib import Path

import pytest

from luckybenkyou_pipeline.models.template import GrammarTemplate
from luckybenkyou_pipeline.process.expand import expand_templates, resolve_alias_expr
from luckybenkyou_pipeline.process.vocab import normalize_vocab
from luckybenkyou_pipeline.spec import load_spec

REPO_ROOT = Path(__file__).resolve().parents[3]
FIXTURE_PATH = Path(__file__).resolve().parents[1] / "fixtures/openjlpt-n5-sample.json"


def test_resolve_alias_expr_composes_plus_tokens_and_fills_defaults() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    bundle = resolve_alias_expr(spec, "Verb", "past+polite+neg")
    assert bundle == {
        "shape": "predicative",
        "tense": "past",
        "polarity": "neg",
        "politeness": "polite",
        "voice": "active",
    }


def test_resolve_alias_expr_rejects_invalid_role_or_feature() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    with pytest.raises(ValueError):
        resolve_alias_expr(spec, "Noun", "masu")
    with pytest.raises(ValueError):
        resolve_alias_expr(spec, "Adjective", "unknown_alias")


def test_expand_n1_no_n2_matches_spec_sample_form() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    raw_vocab = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    vocab = normalize_vocab(raw_vocab)
    templates_data = json.loads(
        (Path(__file__).resolve().parents[1] / "fixtures/templates-frozen-n5/core.json").read_text(
            encoding="utf-8"
        )
    )
    templates = [GrammarTemplate.model_validate(t) for t in templates_data]
    n1_no_n2 = [t for t in templates if t.id == "n1-no-n2"]

    forms = expand_templates(n1_no_n2, vocab, spec)
    assert len(forms) == 3

    bare_form = next(f for f in forms if f.id == "n1-no-n2#n1=bare|n2=bare")
    assert bare_form.written == "N1(bare)のN2(bare)"
    assert bare_form.slots[0].vocab_pool_id == "noun[n|pn,semantic_tags=person|place]"
    assert bare_form.slots[0].quiz == []
    assert bare_form.slots[1].quiz == ["particle"]
    assert bare_form.slots[2].vocab_pool_id == "noun[n,semantic_tags=object]"
    assert bare_form.slots[2].quiz == []
    assert bare_form.result.role == "Noun"
    assert bare_form.result.head == "n2"
    assert bare_form.result.bundle_id == "bare"
    assert bare_form.result.constraints == {
        "semantic_tags": ["object"],
        "valid_subtypes": ["n"],
    }


def test_expand_v_hou_ga_ii_resolves_fixed_lexeme_and_vary_aliases() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    raw_vocab = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    vocab = normalize_vocab(raw_vocab)
    templates_data = json.loads(
        (Path(__file__).resolve().parents[1] / "fixtures/templates-frozen-n5/core.json").read_text(
            encoding="utf-8"
        )
    )
    templates = [GrammarTemplate.model_validate(t) for t in templates_data]
    v_hou = [t for t in templates if t.id == "v-hou-ga-ii"]

    forms = expand_templates(v_hou, vocab, spec)
    assert len(forms) == 4  # {ta, nai} x {plain, polite}

    polite_ta = next(
        f for f in forms if f.id == "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite"
    )
    assert polite_ta.written == "V1(ta)ほうがいい(polite)"
    assert polite_ta.slots[0].quiz == ["form"]
    assert polite_ta.slots[1].quiz == []
    assert polite_ta.slots[2].quiz == ["particle"]
    ii_slot = polite_ta.slots[3]
    assert ii_slot.lexeme_id == "e37a087c0f:adj"
    assert ii_slot.lexeme is None
    assert ii_slot.alias == "polite"
    assert ii_slot.quiz == []
    assert polite_ta.result.role == "Adjective"
    assert polite_ta.result.head == "ii"
    assert polite_ta.result.bundle_id == "pred.nonpast.aff.polite"


def test_expand_fixed_lexeme_falls_back_to_inline_when_missing_from_vocab() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    tmpl = GrammarTemplate.model_validate(
        {
            "id": "v-te-hoshii",
            "written": "Vてほしい",
            "jlpt_level": "N5",
            "topics": ["desire"],
            "description": "Want someone to do V.",
            "slots": [
                {"id": "v1", "role": "Verb", "transitivity": "any", "form": "te"},
                {"id": "hoshii", "role": "Fixed", "lexeme": "ほしい:adj-i", "form": "plain"},
            ],
            "result": {"follows": "hoshii"},
        }
    )
    forms = expand_templates([tmpl], [], spec)
    assert len(forms) == 1
    hoshii = forms[0].slots[1]
    assert hoshii.lexeme_id is None
    assert hoshii.lexeme is not None
    assert hoshii.lexeme.word == "ほしい"
    assert hoshii.lexeme.conj_class == "adj-i"
    assert hoshii.lexeme.role == "Adjective"


def test_expand_deduplicates_overlapping_forms_and_vary_for_unique_form_ids() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    tmpl = GrammarTemplate.model_validate(
        {
            "id": "adj-test",
            "written": "Adj",
            "jlpt_level": "N5",
            "topics": ["test"],
            "description": "Overlap test.",
            "slots": [
                {"id": "adj1", "role": "Adjective", "forms": ["plain", "past"], "vary": ["tense"]},
            ],
            "result": {"follows": "adj1"},
        }
    )
    forms = expand_templates([tmpl], [], spec)
    form_ids = [f.id for f in forms]
    assert len(form_ids) == len(set(form_ids)) == 2


def test_expand_preserves_sorted_semantic_tags_in_pools_and_explicit_result() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    tmpl = GrammarTemplate.model_validate(
        {
            "id": "sem-np",
            "written": "N1",
            "jlpt_level": "N5",
            "topics": ["test"],
            "description": "ExplicitResult with semantic_tags and no valid_subtypes.",
            "slots": [
                {
                    "id": "n1",
                    "role": "Noun",
                    "valid_subtypes": ["n"],
                    "semantic_tags": ["place", "food"],
                    "form": "bare",
                }
            ],
            "result": {
                "role": "Noun",
                "form": "bare",
                "semantic_tags": ["person"],
            },
        }
    )
    forms = expand_templates([tmpl], [], spec)
    assert len(forms) == 1
    assert forms[0].slots[0].vocab_pool_id == "noun[n,semantic_tags=food|place]"
    assert forms[0].result.constraints == {"semantic_tags": ["person"]}
