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
