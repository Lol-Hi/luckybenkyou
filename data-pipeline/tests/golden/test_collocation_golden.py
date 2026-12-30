from __future__ import annotations

import json
from pathlib import Path

from luckybenkyou_pipeline.models.filled import FilledGrammarOutput
from luckybenkyou_pipeline.process.build import build_dataset
from luckybenkyou_pipeline.process.noun_semantics import FixtureLookup
from luckybenkyou_pipeline.process.verb_collocations import FixtureVerbLookup
from luckybenkyou_pipeline.spec import load_spec
from luckybenkyou_pipeline.validate.validator import validate_filled_output

PIPELINE_ROOT = Path(__file__).resolve().parents[2]
REPO_ROOT = PIPELINE_ROOT.parent
SPEC_ROOT = REPO_ROOT / "spec"


def test_collocation_filled_sample_round_trip() -> None:
    spec = load_spec(SPEC_ROOT)
    raw_sample = json.loads(
        (SPEC_ROOT / "examples/collocation-filled-sample.json").read_text(encoding="utf-8")
    )
    parsed = FilledGrammarOutput.model_validate(raw_sample)
    validated = validate_filled_output(parsed, spec)
    assert validated.model_dump(exclude_none=True) == raw_sample


def test_collocated_fixture_build_matches_filled_schema(tmp_path: Path) -> None:
    spec = load_spec(SPEC_ROOT)
    templates_dir = tmp_path / "templates"
    n5_dir = templates_dir / "n5"
    n5_dir.mkdir(parents=True)
    (n5_dir / "colloc.json").write_text(
        json.dumps(
            [
                {
                    "id": "golden-noun-wo-verb",
                    "written": "NをV",
                    "jlpt_level": "N5",
                    "topics": ["collocation"],
                    "description": "Golden collocated template",
                    "slots": [
                        {
                            "id": "obj",
                            "role": "Noun",
                            "valid_subtypes": ["n"],
                            "collocates_with": {"slot": "verb", "arg": "object"},
                            "allow_nesting": False,
                            "form": "bare",
                        },
                        {"id": "p", "role": "Particle", "surface": "を"},
                        {
                            "id": "verb",
                            "role": "Verb",
                            "transitivity": "vt",
                            "allow_nesting": False,
                            "form": "nonpast+polite",
                        },
                    ],
                    "result": {"follows": "verb"},
                }
            ]
        ),
        encoding="utf-8",
    )

    raw_vocab = [
        {
            "id": "pan-1",
            "jmdict_id": 2000001,
            "word": "パン",
            "reading": "パン",
            "romaji": "pan",
            "meanings": ["bread"],
            "pos": ["n"],
            "level": "N5",
        },
        {
            "id": "eat-1",
            "jmdict_id": 1358280,
            "word": "食べる",
            "reading": "たべる",
            "romaji": "taberu",
            "meanings": ["to eat"],
            "pos": ["v1", "vt"],
            "level": "N5",
        },
    ]
    artifact = build_dataset(
        raw_vocab_entries=raw_vocab,
        templates_dir=templates_dir,
        spec=spec,
        levels=["N5"],
        tagger=FixtureLookup({"パン": ["food", "inanimate"]}),
        verb_lookup=FixtureVerbLookup({"食べる": {"object": ["food"]}}),
    )
    validate_filled_output(artifact.filled, spec, vocab=artifact.vocab)
    obj_slot = artifact.filled.forms[0].slots[0]
    assert obj_slot.collocations is not None
    assert obj_slot.collocations.driver_slot == "verb"
    assert obj_slot.vocab_pool_id is None
    assert obj_slot.grammar_pool_id is None
