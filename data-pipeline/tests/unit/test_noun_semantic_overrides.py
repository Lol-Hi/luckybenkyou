import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from luckybenkyou_pipeline.models.vocab import NounRecord, VerbRecord
from luckybenkyou_pipeline.process.noun_semantic_overrides import (
    AddOverride,
    RemoveOverride,
    SetOverride,
    SplitOverride,
    SplitSense,
    load_noun_semantic_overrides,
    overrides_from_models,
)
from luckybenkyou_pipeline.process.noun_semantics import FixtureLookup, tag_nouns
from luckybenkyou_pipeline.spec import load_spec

REPO_ROOT = Path(__file__).resolve().parents[3]


def _noun(
    vid: str,
    word: str,
    reading: str,
    *,
    jmdict_id: int = 1,
    meanings: list[str] | None = None,
) -> NounRecord:
    return NounRecord(
        id=vid,
        openjlpt_id=vid.split(":")[0],
        jmdict_id=jmdict_id,
        word=word,
        reading=reading,
        romaji="x",
        meanings=meanings or [word],
        conj_class="n",
        jlpt_level="N5",
        noun_subtypes=["n"],
    )


def test_load_semantic_overrides_valid_file_and_sha256(tmp_path: Path) -> None:
    spec = load_spec(REPO_ROOT / "spec")
    path = tmp_path / "overrides.json"
    payload = {
        "version": 1,
        "overrides": [
            {"word": "私", "reading": "わたくし", "op": "set", "tags": ["person"]},
            {"word": "お茶", "reading": "おちゃ", "op": "add", "tags": ["drink"]},
            {"word": "スリッパ", "reading": "スリッパ", "op": "remove", "tags": ["person"]},
            {
                "word": "魚",
                "reading": "さかな",
                "op": "split",
                "senses": [
                    {"sense": "animal", "tags": ["animate"], "meanings": ["fish (living animal)"]},
                    {"sense": "food", "tags": ["food", "inanimate"], "meanings": ["fish (food)"]},
                ],
            },
        ],
    }
    raw_bytes = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
    path.write_bytes(raw_bytes)

    loaded = load_noun_semantic_overrides(path, spec)
    assert len(loaded.overrides) == 4
    assert loaded.path == path
    assert len(loaded.sha256) == 64

    # Identical content produces identical hash
    loaded_again = load_noun_semantic_overrides(path, spec)
    assert loaded_again.sha256 == loaded.sha256


@pytest.mark.parametrize(
    ("bad_override", "match"),
    [
        (
            {"word": "パン", "reading": "パン", "op": "set", "tags": ["food"]},
            "exactly 1 animacy",
        ),
        (
            {"word": "謎", "reading": "なぞ", "op": "set", "tags": ["person", "place"]},
            "exactly 1 animacy",
        ),
        (
            {"word": "謎", "reading": "なぞ", "op": "add", "tags": ["person", "place"]},
            "at most 1 animacy",
        ),
        (
            {"word": "犬", "reading": "いぬ", "op": "set", "tags": ["bogus_tag"]},
            "unknown semantic tag",
        ),
        (
            {
                "word": "魚",
                "reading": "さかな",
                "op": "split",
                "senses": [
                    {"sense": "animal", "tags": ["animate"]},
                    {"sense": "food", "tags": ["food"]},
                ],
            },
            "exactly 1 animacy",
        ),
    ],
)
def test_load_semantic_overrides_rejects_invalid_tags_and_animacy(
    tmp_path: Path,
    bad_override: dict[str, object],
    match: str,
) -> None:
    spec = load_spec(REPO_ROOT / "spec")
    path = tmp_path / "bad_overrides.json"
    path.write_text(
        json.dumps({"version": 1, "overrides": [bad_override]}, ensure_ascii=False),
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match=match):
        load_noun_semantic_overrides(path, spec)


def test_load_semantic_overrides_rejects_malformed_models(tmp_path: Path) -> None:
    spec = load_spec(REPO_ROOT / "spec")

    with pytest.raises(ValidationError):
        SplitOverride(
            word="魚",
            reading="さかな",
            op="split",
            senses=[SplitSense(sense="only_one", tags=["animate"])],
        )

    with pytest.raises(ValidationError):
        SplitOverride(
            word="魚",
            reading="さかな",
            op="split",
            senses=[
                SplitSense(sense="bad slug!", tags=["animate"]),
                SplitSense(sense="food", tags=["food", "inanimate"]),
            ],
        )

    with pytest.raises(ValidationError):
        SplitOverride(
            word="魚",
            reading="さかな",
            op="split",
            senses=[
                SplitSense(sense="animal", tags=["animate"], meanings=[]),
                SplitSense(sense="food", tags=["food", "inanimate"]),
            ],
        )

    with pytest.raises(ValueError, match="Duplicate"):
        overrides_from_models(
            [
                SetOverride(word="私", reading="わたくし", op="set", tags=["person"]),
                AddOverride(word="私", reading="わたくし", op="add", tags=["person"]),
            ],
            spec,
        )

    with pytest.raises(ValueError, match="Cannot mix broad"):
        overrides_from_models(
            [
                SetOverride(word="橋", reading="はし", op="set", tags=["place"]),
                SetOverride(word="橋", reading="はし", jmdict_id=123, op="set", tags=["object"]),
            ],
            spec,
        )

    with pytest.raises(ValueError, match="Duplicate sense"):
        SplitOverride(
            word="魚",
            reading="さかな",
            op="split",
            senses=[
                SplitSense(sense="same", tags=["animate"]),
                SplitSense(sense="same", tags=["food", "inanimate"]),
            ],
        )

    bad_path = tmp_path / "empty_word.json"
    bad_path.write_text(
        json.dumps(
            {
                "version": 1,
                "overrides": [{"word": "", "reading": "あ", "op": "remove", "tags": ["person"]}],
            }
        ),
        encoding="utf-8",
    )
    with pytest.raises(ValidationError):
        load_noun_semantic_overrides(bad_path, spec)

    assert RemoveOverride(word="x", reading="y", op="remove", tags=["person"]).op == "remove"



def test_tag_nouns_applies_set_add_remove_split_and_tracks_report() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    lookup = FixtureLookup(
        {
            "スリッパ": ["footwear", "person"],
            "先生": ["person"],  # remove 'animate' should also strip 'person'
            "お茶": ["inanimate"],
            "犬": ["animate"],
        }
    )
    overrides = overrides_from_models(
        [
            SetOverride(word="私", reading="わたくし", op="set", tags=["person"]),
            AddOverride(word="お茶", reading="おちゃ", op="add", tags=["drink"]),
            RemoveOverride(word="スリッパ", reading="スリッパ", op="remove", tags=["person"]),
            SplitOverride(
                word="魚",
                reading="さかな",
                op="split",
                senses=[
                    SplitSense(sense="animal", tags=["animate"], meanings=["fish (animal)"]),
                    SplitSense(sense="food", tags=["food", "inanimate"]),
                ],
            ),
            SetOverride(word="未登録", reading="みとうろく", op="set", tags=["object"]),
        ],
        spec,
    )
    verb = VerbRecord(
        id="v1:verb",
        openjlpt_id="v1",
        jmdict_id=99,
        word="食べる",
        reading="たべる",
        romaji="taberu",
        meanings=["to eat"],
        conj_class="v1",
        jlpt_level="N5",
        is_transitive=True,
        is_intransitive=False,
    )
    records = [
        _noun("n1:noun", "私", "わたくし", jmdict_id=10, meanings=["I"]),
        _noun("n2:noun", "お茶", "おちゃ", jmdict_id=11, meanings=["tea"]),
        _noun("n3:noun", "スリッパ", "スリッパ", jmdict_id=12, meanings=["slippers"]),
        _noun("n4:noun", "魚", "さかな", jmdict_id=13, meanings=["fish"]),
        _noun("n5:noun", "犬", "いぬ", jmdict_id=14, meanings=["dog"]),
        verb,
    ]

    tagged, report = tag_nouns(records, lookup, spec, overrides=overrides)
    nouns_by_id = {r.id: r for r in tagged if isinstance(r, NounRecord)}
    by_id = {r.id: r for r in tagged}

    assert "n4:noun" not in nouns_by_id
    assert nouns_by_id["n1:noun"].semantic_tags == ["animate", "person"]
    assert nouns_by_id["n2:noun"].semantic_tags == ["drink", "inanimate"]
    assert nouns_by_id["n3:noun"].semantic_tags == ["footwear", "inanimate", "object"]
    assert nouns_by_id["n4:noun#animal"].semantic_tags == ["animate"]
    assert nouns_by_id["n4:noun#animal"].meanings == ["fish (animal)"]
    assert nouns_by_id["n4:noun#food"].semantic_tags == ["food", "inanimate"]
    assert nouns_by_id["n4:noun#food"].meanings == ["fish"]
    assert nouns_by_id["n5:noun"].semantic_tags == ["animate"]
    assert by_id["v1:verb"] == verb

    assert report.total_nouns == 6
    assert report.tagged_nouns == 6
    assert report.overridden_nouns == 4
    assert report.split_nouns == 1
    assert report.unmatched_overrides == ("未登録 (みとうろく)",)
    assert report.summary()["overridden_nouns"] == 4
    assert report.summary()["split_nouns"] == 1
    assert report.summary()["unmatched_overrides"] == 1


def test_remove_parent_tag_strips_implied_child_and_fails_loudly_on_zero_animacy() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    lookup = FixtureLookup({"先生": ["person"]})
    overrides = overrides_from_models(
        [RemoveOverride(word="先生", reading="せんせい", op="remove", tags=["animate"])],
        spec,
    )
    with pytest.raises(ValueError, match="exactly 1 animacy"):
        tag_nouns([_noun("n1:noun", "先生", "せんせい")], lookup, spec, overrides=overrides)


def test_add_override_failing_animacy_post_closure_raises_loudly() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    lookup = FixtureLookup({"謎": ["animate"]})
    overrides = overrides_from_models(
        [AddOverride(word="謎", reading="なぞ", op="add", tags=["place"])],
        spec,
    )
    with pytest.raises(ValueError, match="exactly 1 animacy"):
        tag_nouns([_noun("n1:noun", "謎", "なぞ")], lookup, spec, overrides=overrides)


def test_homograph_ambiguity_fails_without_jmdict_id_and_resolves_with_jmdict_id() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    lookup = FixtureLookup({})
    records = [
        _noun("n1:noun", "橋", "はし", jmdict_id=1001, meanings=["bridge"]),
        _noun("n2:noun", "箸", "はし", jmdict_id=1002, meanings=["chopsticks"]),
        _noun("n3:noun", "はし", "はし", jmdict_id=1003, meanings=["edge"]),
    ]
    # Duplicate (word, reading) pair:
    dup_records = [
        _noun("n1:noun", "はし", "はし", jmdict_id=1001, meanings=["bridge"]),
        _noun("n2:noun", "はし", "はし", jmdict_id=1002, meanings=["chopsticks"]),
    ]
    ambiguous = overrides_from_models(
        [SetOverride(word="はし", reading="はし", op="set", tags=["place"])],
        spec,
    )
    with pytest.raises(ValueError, match="jmdict_id"):
        tag_nouns(dup_records, lookup, spec, overrides=ambiguous)

    scoped = overrides_from_models(
        [
            SetOverride(word="はし", reading="はし", jmdict_id=1001, op="set", tags=["place"]),
            SetOverride(word="はし", reading="はし", jmdict_id=1002, op="set", tags=["object"]),
        ],
        spec,
    )
    tagged, _ = tag_nouns(dup_records, lookup, spec, overrides=scoped)
    nouns_by_id = {r.id: r for r in tagged if isinstance(r, NounRecord)}
    assert nouns_by_id["n1:noun"].semantic_tags == ["inanimate", "place"]
    assert nouns_by_id["n2:noun"].semantic_tags == ["inanimate", "object"]
    assert len(records) == 3


def test_japanese_animacy_edge_cases_fixture_plant_robot_ghost() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    # Simulate WN-JA tagging 植物 as biological animate and missing ロボット / 幽霊.
    lookup = FixtureLookup({"植物": ["animate"]})
    overrides = overrides_from_models(
        [
            SetOverride(word="植物", reading="しょくぶつ", op="set", tags=["inanimate"]),
            SetOverride(word="ロボット", reading="ロボット", op="set", tags=["animate"]),
            SetOverride(word="幽霊", reading="ゆうれい", op="set", tags=["animate"]),
        ],
        spec,
    )
    records = [
        _noun("n3_plant:noun", "植物", "しょくぶつ", jmdict_id=1357300, meanings=["plant"]),
        _noun("ext_robot:noun", "ロボット", "ロボット", jmdict_id=1145760, meanings=["robot"]),
        _noun("n1_ghost:noun", "幽霊", "ゆうれい", jmdict_id=1540590, meanings=["ghost"]),
    ]
    tagged, report = tag_nouns(records, lookup, spec, overrides=overrides)
    nouns_by_id = {r.id: r for r in tagged if isinstance(r, NounRecord)}
    assert nouns_by_id["n3_plant:noun"].semantic_tags == ["inanimate"]
    assert nouns_by_id["ext_robot:noun"].semantic_tags == ["animate"]
    assert nouns_by_id["n1_ghost:noun"].semantic_tags == ["animate"]
    assert report.overridden_nouns == 3
    assert report.unmatched_overrides == ()



def test_checked_in_semantic_overrides_file_validates_against_spec() -> None:
    from luckybenkyou_pipeline.process.noun_semantic_overrides import default_noun_overrides_path

    spec = load_spec(REPO_ROOT / "spec")
    loaded = load_noun_semantic_overrides(default_noun_overrides_path(), spec)
    assert len(loaded.overrides) >= 85



def test_build_dataset_rejects_overrides_without_tagger(tmp_path: Path) -> None:
    from luckybenkyou_pipeline.process.build import build_dataset

    spec = load_spec(REPO_ROOT / "spec")
    overrides = overrides_from_models(
        [SetOverride(word="私", reading="わたくし", op="set", tags=["person"])],
        spec,
    )
    tpl_dir = tmp_path / "templates"
    tpl_dir.mkdir()
    (tpl_dir / "core.json").write_text("[]", encoding="utf-8")

    with pytest.raises(ValueError, match="tagger is None"):
        build_dataset(
            raw_vocab_entries=[],
            templates_dir=tpl_dir,
            spec=spec,
            levels=["N5"],
            tagger=None,
            overrides=overrides,
        )
