import json
from pathlib import Path

import pytest

from luckybenkyou_pipeline.models.vocab import VerbRecord
from luckybenkyou_pipeline.spec import load_spec
from luckybenkyou_pipeline.validate.validator import (
    ValidationIssueError,
    load_and_validate_templates,
    validate_filled_output,
    validate_templates_data,
    validate_vocab,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
PIPELINE_ROOT = Path(__file__).resolve().parents[2]


def test_all_repo_templates_validate_against_schema_and_spec() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    templates_dir = PIPELINE_ROOT / "templates"
    template_files = sorted(templates_dir.rglob("*.json"))
    assert len(template_files) >= 1

    templates, raw_by_id = load_and_validate_templates(templates_dir, spec)
    assert len(templates) == 8
    assert set(raw_by_id.keys()) == {
        "n1-wa-n2",
        "n1-ga-n2",
        "n1-mo-n2",
        "n1-no-n2",
        "n1-wo-v1",
        "n1-wa-adj1",
        "n1-ga-adj1",
        "v-hou-ga-ii",
    }


def test_validator_rejects_unsupported_vocab_conj_class() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    bad_verb = VerbRecord(
        id="bad:verb",
        openjlpt_id="bad",
        jmdict_id=1,
        word="下さる",
        reading="くださる",
        romaji="kudasaru",
        meanings=["to give"],
        conj_class="v5aru",
        jlpt_level="N5",
        is_transitive=True,
        is_intransitive=False,
    )
    with pytest.raises(ValidationIssueError, match="v5aru"):
        validate_vocab([bad_verb], spec)


def test_validator_rejects_bad_template_follows_and_conj_class() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    bad_follows = [
        {
            "id": "bad-follows",
            "written": "NはN",
            "jlpt_level": "N5",
            "topics": ["test"],
            "description": "Follows particle",
            "slots": [
                {"id": "n1", "role": "Noun", "valid_subtypes": ["n"], "form": "bare"},
                {"id": "ha", "role": "Particle", "surface": "は", "reading": "は"},
            ],
            "result": {"follows": "ha"},
        }
    ]
    with pytest.raises(ValidationIssueError, match="ha"):
        validate_templates_data(bad_follows, spec)

    bad_fixed_class = [
        {
            "id": "bad-fixed-class",
            "written": "V",
            "jlpt_level": "N5",
            "topics": ["test"],
            "description": "Unsupported fixed class",
            "slots": [
                {
                    "id": "kudasaru",
                    "role": "Fixed",
                    "lexeme": "下さる:v5aru",
                    "form": "plain",
                }
            ],
            "result": {"follows": "kudasaru"},
        }
    ]
    with pytest.raises(ValidationIssueError, match="v5aru"):
        validate_templates_data(bad_fixed_class, spec)


def test_validator_rejects_bad_bundle_id_in_filled_output() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    sample = json.loads(
        (REPO_ROOT / "spec/examples/filled-grammar-sample.json").read_text(encoding="utf-8")
    )
    validate_filled_output(sample, spec)

    sample["forms"][0]["slots"][0]["bundle_id"] = "pred.past.neg.plain"
    with pytest.raises(ValidationIssueError, match="bundle_id"):
        validate_filled_output(sample, spec)


def test_validator_rejects_bad_grammar_pool_references() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    base = json.loads(
        (REPO_ROOT / "spec/examples/filled-grammar-sample.json").read_text(encoding="utf-8")
    )

    bad_slot_ref = json.loads(json.dumps(base))
    bad_slot_ref["forms"][0]["slots"][0]["grammar_pool_id"] = "missing@bare@N5"
    with pytest.raises(ValidationIssueError, match="grammar_pool_id"):
        validate_filled_output(bad_slot_ref, spec)

    bad_role = json.loads(json.dumps(base))
    bad_role["grammar_pools"]["noun[n|pn]@bare@N5"]["role"] = "Verb"
    with pytest.raises(ValidationIssueError, match="invalid bundle_id"):
        validate_filled_output(bad_role, spec)

    bad_level = json.loads(json.dumps(base))
    bad_level["grammar_pools"]["noun[n|pn]@bare@N5"]["max_jlpt_level"] = "N4"
    with pytest.raises(ValidationIssueError, match="JLPT level"):
        validate_filled_output(bad_level, spec)
