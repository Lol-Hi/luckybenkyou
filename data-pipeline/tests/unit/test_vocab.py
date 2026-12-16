import json
from pathlib import Path

from luckybenkyou_pipeline.models.vocab import AdjectiveRecord, AdverbRecord, NounRecord, VerbRecord
from luckybenkyou_pipeline.process.vocab import normalize_vocab
from luckybenkyou_pipeline.spec import load_spec

FIXTURE_PATH = Path(__file__).resolve().parents[1] / "fixtures/openjlpt-n5-sample.json"
REPO_ROOT = Path(__file__).resolve().parents[3]


def test_normalize_vocab_covers_all_21_n5_classes() -> None:
    raw = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    records = normalize_vocab(raw)
    spec = load_spec(REPO_ROOT / "spec")

    observed_classes = {r.conj_class for r in records}
    assert observed_classes == spec.supported_classes


def test_normalize_vocab_vs_appends_suru_and_splits_noun_and_verb() -> None:
    raw = [
        {
            "id": "cb29ccdd2a",
            "jmdict_id": 1156800,
            "word": "勉強",
            "reading": "べんきょう",
            "romaji": "benkyou",
            "meanings": ["study"],
            "pos": ["n", "vs", "vt"],
            "level": "N5",
        }
    ]
    records = normalize_vocab(raw)
    assert len(records) == 2

    verb = next(r for r in records if isinstance(r, VerbRecord))
    noun = next(r for r in records if isinstance(r, NounRecord))

    assert verb.id == "cb29ccdd2a:verb"
    assert verb.word == "勉強する"
    assert verb.reading == "べんきょうする"
    assert verb.romaji == "benkyousuru"
    assert verb.conj_class == "vs"
    assert verb.is_transitive is True
    assert verb.is_intransitive is False

    assert noun.id == "cb29ccdd2a:noun"
    assert noun.word == "勉強"
    assert noun.conj_class == "n"
    assert noun.noun_subtypes == ["n"]


def test_normalize_vocab_preserves_id_format_and_types() -> None:
    raw = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    records = normalize_vocab(raw)
    by_id = {r.id: r for r in records}

    ii = by_id["e37a087c0f:adj"]
    assert isinstance(ii, AdjectiveRecord)
    assert ii.conj_class == "adj-ix"

    are = by_id["d727a76b22:noun"]
    assert isinstance(are, NounRecord)
    assert are.noun_subtypes == ["pn"]

    dandan = by_id["55dbb815ba:adv"]
    assert isinstance(dandan, AdverbRecord)
    assert dandan.conj_class == "adv-to"
