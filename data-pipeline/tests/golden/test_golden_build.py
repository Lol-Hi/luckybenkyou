import json
from pathlib import Path

from luckybenkyou_pipeline.process.build import build_dataset
from luckybenkyou_pipeline.spec import load_spec

REPO_ROOT = Path(__file__).resolve().parents[3]
PIPELINE_ROOT = Path(__file__).resolve().parents[2]
FIXTURE_PATH = PIPELINE_ROOT / "tests/fixtures/openjlpt-n5-sample.json"
GOLDEN_PATH = PIPELINE_ROOT / "tests/golden/expected-n5-sample.json"


def test_golden_build_matches_checked_in_snapshot() -> None:
    from luckybenkyou_pipeline.process.noun_semantics import FixtureLookup

    spec = load_spec(REPO_ROOT / "spec")
    raw_vocab = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    tagger = FixtureLookup(
        {
            "先生": ["person"],
            "家": ["place"],
            "青": ["object"],
            "赤": ["object"],
            "あれ": ["object"],
        }
    )
    artifact = build_dataset(
        raw_vocab_entries=raw_vocab,
        templates_dir=PIPELINE_ROOT / "tests/fixtures/templates-frozen-n5",
        spec=spec,
        levels=["N5"],
        openjlpt_ref="fixture-n5-v1",
        tagger=tagger,
    )

    actual_dict = artifact.filled.model_dump(exclude_none=True)
    expected_dict = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))
    assert actual_dict == expected_dict


def test_semantic_build_narrows_vocab_and_grammar_pools_deterministically() -> None:
    from luckybenkyou_pipeline.process.noun_semantics import FixtureLookup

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



def test_split_override_separates_dual_animacy_noun_pools(tmp_path: Path) -> None:
    from luckybenkyou_pipeline.process.noun_semantic_overrides import (
        SplitOverride,
        SplitSense,
        overrides_from_models,
    )
    from luckybenkyou_pipeline.process.noun_semantics import FixtureLookup

    spec = load_spec(REPO_ROOT / "spec")
    templates_dir = tmp_path / "templates"
    templates_dir.mkdir()
    base_templates = json.loads(
        (PIPELINE_ROOT / "tests/fixtures/templates-semantic/core.json").read_text(
            encoding="utf-8"
        )
    )
    base_templates.append(
        {
            "id": "food-wo-taberu",
            "written": "N1(food)をたべる",
            "jlpt_level": "N5",
            "topics": ["particles"],
            "description": "Eat food",
            "slots": [
                {
                    "id": "n1",
                    "role": "Noun",
                    "valid_subtypes": ["n"],
                    "form": "bare",
                    "semantic_tags": ["food"],
                },
                {"id": "p1", "role": "Particle", "surface": "を"},
                {"id": "v1", "role": "Fixed", "lexeme": "食べる:v1", "form": "plain"},
            ],
            "result": {"follows": "v1"},
        }
    )
    (templates_dir / "core.json").write_text(
        json.dumps(base_templates, ensure_ascii=False),
        encoding="utf-8",
    )

    raw_vocab = json.loads(FIXTURE_PATH.read_text(encoding="utf-8")) + [
        {
            "id": "fish000001",
            "jmdict_id": 1578010,
            "word": "魚",
            "reading": "さかな",
            "romaji": "sakana",
            "meanings": ["fish"],
            "pos": ["n"],
            "level": "N5",
        }
    ]
    tagger = FixtureLookup(
        {
            "家": ["place"],
            "先生": ["person"],
            "魚": ["animate", "food", "inanimate"],
        }
    )
    overrides = overrides_from_models(
        [
            SplitOverride(
                word="魚",
                reading="さかな",
                op="split",
                senses=[
                    SplitSense(sense="animal", tags=["animate"], meanings=["fish (living animal)"]),
                    SplitSense(sense="food", tags=["food", "inanimate"], meanings=["fish (food)"]),
                ],
            )
        ],
        spec,
    )
    artifact = build_dataset(
        raw_vocab_entries=raw_vocab,
        templates_dir=templates_dir,
        spec=spec,
        levels=["N5"],
        openjlpt_ref="fixture-split-v1",
        tagger=tagger,
        overrides=overrides,
    )

    vocab_pools = artifact.filled.vocab_pools
    assert "fish000001:noun#animal" in vocab_pools["noun[n,semantic_tags=animate]"].vocab_ids
    assert "fish000001:noun#food" not in vocab_pools["noun[n,semantic_tags=animate]"].vocab_ids
    assert "fish000001:noun#food" in vocab_pools["noun[n,semantic_tags=food]"].vocab_ids
    assert "fish000001:noun#animal" not in vocab_pools["noun[n,semantic_tags=food]"].vocab_ids
    assert artifact.semantic is not None
    assert artifact.semantic["noun_overrides_sha256"] == overrides.sha256
    assert artifact.semantic["report"]["split_nouns"] == 1



def test_build_dataset_honors_allow_nesting_false_on_inflectable_slot(tmp_path: Path) -> None:
    from luckybenkyou_pipeline.process.noun_semantics import FixtureLookup

    spec = load_spec(REPO_ROOT / "spec")
    templates_dir = tmp_path / "templates"
    templates_dir.mkdir()
    templates_payload = [
        {
            "id": "n1-no-n2",
            "written": "N1のN2",
            "jlpt_level": "N5",
            "topics": ["particles"],
            "description": "Possession",
            "slots": [
                {
                    "id": "n1",
                    "role": "Noun",
                    "valid_subtypes": ["n"],
                    "semantic_tags": ["object"],
                    "form": "bare",
                    "allow_nesting": False,
                },
                {"id": "no", "role": "Particle", "surface": "の"},
                {
                    "id": "n2",
                    "role": "Noun",
                    "valid_subtypes": ["n"],
                    "semantic_tags": ["object"],
                    "form": "bare",
                },
            ],
            "result": {"follows": "n2"},
        }
    ]
    (templates_dir / "core.json").write_text(
        json.dumps(templates_payload, ensure_ascii=False),
        encoding="utf-8",
    )

    raw_vocab = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    artifact = build_dataset(
        raw_vocab_entries=raw_vocab,
        templates_dir=templates_dir,
        spec=spec,
        levels=["N5"],
        openjlpt_ref="fixture-no-nest-v1",
        tagger=FixtureLookup({"青": ["object"], "赤": ["object"]}),
    )
    form = artifact.filled.forms[0]
    assert form.slots[0].grammar_pool_id is None
    assert form.slots[2].grammar_pool_id == "noun[n,semantic_tags=object]@bare@N5"


def test_live_n5_core_templates_semantic_pools_nesting_and_siblings() -> None:
    from luckybenkyou_pipeline.process.noun_semantics import FixtureLookup
    from luckybenkyou_pipeline.process.verb_collocations import FixtureVerbLookup

    spec = load_spec(REPO_ROOT / "spec")
    raw_vocab = [
        {
            "id": "sensei0001",
            "jmdict_id": 1387000,
            "word": "先生",
            "reading": "せんせい",
            "romaji": "sensei",
            "meanings": ["teacher"],
            "pos": ["n"],
            "level": "N5",
        },
        {
            "id": "gakkou0001",
            "jmdict_id": 1207610,
            "word": "学校",
            "reading": "がっこう",
            "romaji": "gakkou",
            "meanings": ["school"],
            "pos": ["n"],
            "level": "N5",
        },
        {
            "id": "kasa000001",
            "jmdict_id": 1299470,
            "word": "傘",
            "reading": "かさ",
            "romaji": "kasa",
            "meanings": ["umbrella"],
            "pos": ["n"],
            "level": "N5",
        },
        {
            "id": "pan0000001",
            "jmdict_id": 1099730,
            "word": "パン",
            "reading": "パン",
            "romaji": "pan",
            "meanings": ["bread"],
            "pos": ["n"],
            "level": "N5",
        },
        {
            "id": "taberu0001",
            "jmdict_id": 1358280,
            "word": "食べる",
            "reading": "たべる",
            "romaji": "taberu",
            "meanings": ["to eat"],
            "pos": ["v1", "vt"],
            "level": "N5",
        },
        {
            "id": "iru0000001",
            "jmdict_id": 1577980,
            "word": "いる",
            "reading": "いる",
            "romaji": "iru",
            "meanings": ["to be (animate)"],
            "pos": ["v1", "vi"],
            "level": "N5",
        },
        {
            "id": "aru0000001",
            "jmdict_id": 1296400,
            "word": "ある",
            "reading": "ある",
            "romaji": "aru",
            "meanings": ["to be (inanimate)"],
            "pos": ["v5r-i", "vi"],
            "level": "N5",
        },
        {
            "id": "ii00000001",
            "jmdict_id": 2820690,
            "word": "いい",
            "reading": "いい",
            "romaji": "ii",
            "meanings": ["good"],
            "pos": ["adj-ix"],
            "level": "N5",
        },
    ]
    tagger = FixtureLookup(
        {
            "先生": ["person"],
            "学校": ["place"],
            "傘": ["object"],
            "パン": ["food", "inanimate"],
        }
    )
    verb_lookup = FixtureVerbLookup({"食べる": {"object": ["food"]}})
    artifact = build_dataset(
        raw_vocab_entries=raw_vocab,
        templates_dir=PIPELINE_ROOT / "templates/grammar",
        spec=spec,
        levels=["N5"],
        openjlpt_ref="fixture-live-core-v1",
        tagger=tagger,
        verb_lookup=verb_lookup,
    )

    assert all(vp.vocab_ids for vp in artifact.filled.vocab_pools.values())
    by_tmpl: dict[str, list] = {}
    for form in artifact.filled.forms:
        by_tmpl.setdefault(form.template_id, []).append(form)
    assert len(by_tmpl) == 11

    for tid in ("n1-wa-n2", "n1-ga-n2", "n1-mo-n2"):
        for f in by_tmpl[tid]:
            assert f.slots[2].grammar_pool_id is None
            assert f.slots[1].excluded_distractors
            assert "の" in f.slots[1].excluded_distractors

    for tid in ("person-no-person", "n1-no-n2"):
        for f in by_tmpl[tid]:
            assert f.slots[0].grammar_pool_id is None
            assert f.slots[2].grammar_pool_id is None

    # n1-no-n2 (object) must not suppress or be suppressed by person copulas
    assert by_tmpl["n1-no-n2"][0].slots[1].excluded_distractors == []

    for f in by_tmpl["n1-wo-v1"]:
        assert f.slots[2].grammar_pool_id is None
        assert f.slots[0].collocations is not None

    for tid in ("n1-wa-adj1", "n1-ga-adj1"):
        for f in by_tmpl[tid]:
            assert f.slots[2].grammar_pool_id is None
            assert len(f.slots[1].excluded_distractors) == 1

    for f in by_tmpl["v-hou-ga-ii"]:
        assert f.slots[0].grammar_pool_id is None


def test_siblings_distinguishes_semantic_tags_on_same_particle(tmp_path: Path) -> None:
    from luckybenkyou_pipeline.process.noun_semantics import FixtureLookup

    spec = load_spec(REPO_ROOT / "spec")
    templates_dir = tmp_path / "templates"
    templates_dir.mkdir()
    (templates_dir / "sibs.json").write_text(
        json.dumps(
            [
                {
                    "id": "place-ni-iku",
                    "written": "N1(place)に行く",
                    "jlpt_level": "N5",
                    "topics": ["particles"],
                    "description": "Place with に",
                    "slots": [
                        {
                            "id": "n1",
                            "role": "Noun",
                            "valid_subtypes": ["n"],
                            "semantic_tags": ["place"],
                            "form": "bare",
                        },
                        {"id": "p", "role": "Particle", "surface": "に"},
                        {"id": "v", "role": "Fixed", "surface": "行く", "reading": "いく"},
                    ],
                    "result": {"role": "Verb", "form": "plain", "transitivity": "vi"},
                },
                {
                    "id": "place-he-iku",
                    "written": "N1(place)へ行く",
                    "jlpt_level": "N5",
                    "topics": ["particles"],
                    "description": "Place with へ",
                    "slots": [
                        {
                            "id": "n1",
                            "role": "Noun",
                            "valid_subtypes": ["n"],
                            "semantic_tags": ["place"],
                            "form": "bare",
                        },
                        {"id": "p", "role": "Particle", "surface": "へ"},
                        {"id": "v", "role": "Fixed", "surface": "行く", "reading": "いく"},
                    ],
                    "result": {"role": "Verb", "form": "plain", "transitivity": "vi"},
                },
                {
                    "id": "time-ni-iku",
                    "written": "N1(time)に行く",
                    "jlpt_level": "N5",
                    "topics": ["particles"],
                    "description": "Time with に",
                    "slots": [
                        {
                            "id": "n1",
                            "role": "Noun",
                            "valid_subtypes": ["n"],
                            "semantic_tags": ["time"],
                            "form": "bare",
                        },
                        {"id": "p", "role": "Particle", "surface": "に"},
                        {"id": "v", "role": "Fixed", "surface": "行く", "reading": "いく"},
                    ],
                    "result": {"role": "Verb", "form": "plain", "transitivity": "vi"},
                },
            ],
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    raw_vocab = [
        {
            "id": "gakkou0001",
            "jmdict_id": 1207610,
            "word": "学校",
            "reading": "がっこう",
            "romaji": "gakkou",
            "meanings": ["school"],
            "pos": ["n"],
            "level": "N5",
        },
        {
            "id": "asa0000001",
            "jmdict_id": 1419110,
            "word": "朝",
            "reading": "あさ",
            "romaji": "asa",
            "meanings": ["morning"],
            "pos": ["n"],
            "level": "N5",
        },
    ]
    artifact = build_dataset(
        raw_vocab_entries=raw_vocab,
        templates_dir=templates_dir,
        spec=spec,
        levels=["N5"],
        openjlpt_ref="fixture-sib-v1",
        tagger=FixtureLookup({"学校": ["place"], "朝": ["time"]}),
    )
    by_id = {f.template_id: f for f in artifact.filled.forms}
    assert (
        by_id["place-ni-iku"].slots[0].vocab_pool_id
        != by_id["time-ni-iku"].slots[0].vocab_pool_id
    )
    assert by_id["place-ni-iku"].slots[1].excluded_distractors == ["へ"]
    assert by_id["place-he-iku"].slots[1].excluded_distractors == ["に"]
    assert by_id["time-ni-iku"].slots[1].excluded_distractors == []
