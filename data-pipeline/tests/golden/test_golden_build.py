import json
from pathlib import Path

from luckybenkyou_pipeline.process.build import build_dataset
from luckybenkyou_pipeline.spec import load_spec

REPO_ROOT = Path(__file__).resolve().parents[3]
PIPELINE_ROOT = Path(__file__).resolve().parents[2]
FIXTURE_PATH = PIPELINE_ROOT / "tests/fixtures/openjlpt-n5-sample.json"
GOLDEN_PATH = PIPELINE_ROOT / "tests/golden/expected-n5-sample.json"


def test_golden_build_matches_checked_in_snapshot() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    raw_vocab = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    artifact = build_dataset(
        raw_vocab_entries=raw_vocab,
        templates_dir=PIPELINE_ROOT / "templates/grammar",
        spec=spec,
        levels=["N5"],
        openjlpt_ref="fixture-n5-v1",
    )

    actual_dict = artifact.filled.model_dump(exclude_none=True)
    expected_dict = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))
    assert actual_dict == expected_dict


def test_semantic_build_narrows_vocab_and_grammar_pools_deterministically() -> None:
    from luckybenkyou_pipeline.process.semantic import FixtureLookup

    spec = load_spec(REPO_ROOT / "spec")
    raw_vocab = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    tagger = FixtureLookup(
        {
            "家": ["place"],
            "先生": ["person"],
            "青": ["abstract"],
        }
    )
    artifact = build_dataset(
        raw_vocab_entries=raw_vocab,
        templates_dir=PIPELINE_ROOT / "tests/fixtures/templates-semantic",
        spec=spec,
        levels=["N5"],
        openjlpt_ref="fixture-semantic-v1",
        tagger=tagger,
    )
    vocab_pools = artifact.filled.vocab_pools
    assert vocab_pools["noun[n,semantic_tags=place]"].vocab_ids == ["9f074820b1:noun"]
    assert vocab_pools["noun[n,semantic_tags=person]"].vocab_ids == ["sensei0001:noun"]
    # animate pool includes 先生 (person -> animate) and excludes 家 (place) and 青 (abstract)
    assert vocab_pools["noun[n,semantic_tags=animate]"].vocab_ids == ["sensei0001:noun"]
    # place-no-person result (person) satisfies outer animate slot via taxonomy entailment
    animate_gp_id = "noun[n,semantic_tags=animate]@bare@N5"
    assert animate_gp_id in artifact.filled.grammar_pools
    assert (
        "place-no-person#n1=bare|n2=bare"
        in artifact.filled.grammar_pools[animate_gp_id].form_ids
    )
    animate_form = next(
        f for f in artifact.filled.forms if f.template_id == "animate-ga-iru"
    )
    assert animate_form.slots[0].grammar_pool_id == animate_gp_id
