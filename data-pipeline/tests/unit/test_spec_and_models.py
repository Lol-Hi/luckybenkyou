from pathlib import Path

import pytest
from pydantic import TypeAdapter, ValidationError

from luckybenkyou_pipeline.models.filled import (
    ExpandedGrammarForm,
    ExpandedSlot,
    FilledGrammarOutput,
    GrammarCandidatePool,
    VocabCandidatePool,
)
from luckybenkyou_pipeline.models.template import GrammarTemplate
from luckybenkyou_pipeline.models.vocab import VocabRecord
from luckybenkyou_pipeline.spec import load_spec

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC_DIR = REPO_ROOT / "spec"


def test_load_spec_reads_forms_rules_and_schemas() -> None:
    spec = load_spec(SPEC_DIR)
    assert spec.spec_version == "1.0.0"
    assert len(spec.supported_classes) == 21
    assert "adj-ix" in spec.supported_classes
    assert "bare" in spec.forms["aliases"]
    assert "grammar-template" in spec.schemas
    assert "filled-grammar" in spec.schemas
    assert "vocab" in spec.schemas
    assert "animate" in spec.animacy_tags
    assert "inanimate" in spec.animacy_tags
    assert "animate" in spec.semantic_closures["person"]
    assert "inanimate" in spec.semantic_closures["footwear"]
    assert len(spec.spec_hash) == 64


def test_vocab_pydantic_models_match_vocab_schema_fields() -> None:
    from luckybenkyou_pipeline.models.vocab import (
        AdjectiveRecord,
        AdverbRecord,
        NounRecord,
        VerbRecord,
    )

    spec = load_spec(SPEC_DIR)
    defs = spec.schemas["vocab"]["$defs"]
    model_by_def = {
        "NounRecord": NounRecord,
        "VerbRecord": VerbRecord,
        "AdjectiveRecord": AdjectiveRecord,
        "AdverbRecord": AdverbRecord,
    }
    for def_name, model_cls in model_by_def.items():
        schema_fields = set(defs[def_name]["properties"].keys())
        pydantic_fields = set(model_cls.model_fields.keys())
        assert pydantic_fields == schema_fields, f"Field drift in {def_name}"


def test_template_model_rejects_both_form_and_forms() -> None:
    bad_template = {
        "id": "bad-tmpl",
        "written": "N1",
        "jlpt_level": "N5",
        "topics": ["test"],
        "description": "Invalid slot with both form and forms.",
        "slots": [
            {
                "id": "n1",
                "role": "Noun",
                "valid_subtypes": ["n"],
                "form": "bare",
                "forms": ["bare"],
            }
        ],
        "result": {"follows": "n1"},
    }
    with pytest.raises(ValidationError):
        GrammarTemplate.model_validate(bad_template)


def test_template_model_rejects_fixed_with_both_surface_and_lexeme() -> None:
    bad_template = {
        "id": "bad-fixed",
        "written": "ほう",
        "jlpt_level": "N5",
        "topics": ["test"],
        "description": "Invalid fixed slot with both surface and lexeme.",
        "slots": [
            {
                "id": "hou",
                "role": "Fixed",
                "surface": "ほう",
                "lexeme": "いい:adj-ix",
                "form": "plain",
            }
        ],
        "result": {"follows": "hou"},
    }
    with pytest.raises(ValidationError):
        GrammarTemplate.model_validate(bad_template)


def test_vocab_record_validates_discriminated_union() -> None:
    adapter = TypeAdapter(VocabRecord)
    verb = adapter.validate_python(
        {
            "id": "ada066edfd:verb",
            "openjlpt_id": "ada066edfd",
            "jmdict_id": 1198180,
            "word": "会う",
            "reading": "あう",
            "romaji": "au",
            "meanings": ["to meet"],
            "role": "Verb",
            "conj_class": "v5u",
            "jlpt_level": "N5",
            "is_transitive": False,
            "is_intransitive": True,
        }
    )
    assert verb.role == "Verb"
    assert verb.is_intransitive is True


def test_filled_output_models_roundtrip_spec_example() -> None:
    sample_path = SPEC_DIR / "examples/filled-grammar-sample.json"
    output = FilledGrammarOutput.model_validate_json(sample_path.read_text(encoding="utf-8"))
    assert output.spec_version == "1.0.0"
    assert isinstance(output.vocab_pools["noun[n|pn]"], VocabCandidatePool)
    assert isinstance(output.grammar_pools["noun[n|pn]@bare@N5"], GrammarCandidatePool)
    assert isinstance(output.forms[0], ExpandedGrammarForm)
    assert isinstance(output.forms[0].slots[0], ExpandedSlot)



def test_allow_nesting_defaults_true_on_inflectable_and_is_forbidden_on_non_inflectable() -> None:
    tmpl = GrammarTemplate.model_validate(
        {
            "id": "allow-nesting-test",
            "written": "N1をV1",
            "jlpt_level": "N5",
            "topics": ["test"],
            "description": "Default and explicit allow_nesting checks.",
            "slots": [
                {"id": "n1", "role": "Noun", "valid_subtypes": ["n"], "form": "bare"},
                {
                    "id": "v1",
                    "role": "Verb",
                    "transitivity": "vt",
                    "form": "plain",
                    "allow_nesting": False,
                },
                {"id": "a1", "role": "Adjective", "form": "plain", "allow_nesting": False},
                {"id": "d1", "role": "Adverb", "form": "plain"},
            ],
            "result": {"follows": "v1"},
        }
    )
    assert tmpl.slots[0].allow_nesting is True  # type: ignore[union-attr]
    assert tmpl.slots[1].allow_nesting is False  # type: ignore[union-attr]
    assert tmpl.slots[2].allow_nesting is False  # type: ignore[union-attr]
    assert tmpl.slots[3].allow_nesting is True  # type: ignore[union-attr]

    for bad_slot in (
        {"id": "p1", "role": "Particle", "surface": "を", "allow_nesting": False},
        {"id": "f1", "role": "Fixed", "surface": "ほう", "allow_nesting": False},
        {
            "id": "f2",
            "role": "Fixed",
            "lexeme": "いい:adj-ix",
            "form": "plain",
            "allow_nesting": False,
        },
    ):
        with pytest.raises(ValidationError):
            GrammarTemplate.model_validate(
                {
                    "id": "bad-allow-nesting",
                    "written": "x",
                    "jlpt_level": "N5",
                    "topics": ["test"],
                    "description": "Non-inflectable slot must reject allow_nesting.",
                    "slots": [bad_slot],
                    "result": {"role": "Noun", "form": "bare"},
                }
            )
