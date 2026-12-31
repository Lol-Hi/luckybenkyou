from __future__ import annotations

import json
from pathlib import Path

import pytest

from luckybenkyou_pipeline.models.template import GrammarTemplate
from luckybenkyou_pipeline.models.vocab import NounRecord, VerbRecord
from luckybenkyou_pipeline.process.build import build_dataset
from luckybenkyou_pipeline.process.collocations import intersect_semantic_tags
from luckybenkyou_pipeline.process.expand import expand_templates
from luckybenkyou_pipeline.process.noun_semantics import FixtureLookup
from luckybenkyou_pipeline.process.verb_collocations import FixtureVerbLookup
from luckybenkyou_pipeline.spec import load_spec
from luckybenkyou_pipeline.validate.validator import ValidationIssueError

PIPELINE_ROOT = Path(__file__).resolve().parents[2]
SPEC_ROOT = PIPELINE_ROOT.parent / "spec"


def _make_noun(
    nid: str,
    word: str,
    reading: str,
    tags: list[str],
    jmdict_id: int = 2000001,
) -> NounRecord:
    return NounRecord(
        id=nid,
        openjlpt_id=nid,
        jmdict_id=jmdict_id,
        word=word,
        reading=reading,
        romaji=reading,
        meanings=[word],
        jlpt_level="N5",
        noun_subtypes=["n"],
        semantic_tags=tags,
    )


def _make_verb(
    vid: str,
    word: str,
    reading: str,
    conj_class: str = "v1",
    is_transitive: bool = True,
    jmdict_id: int = 1000001,
) -> VerbRecord:
    return VerbRecord(
        id=vid,
        openjlpt_id=vid,
        jmdict_id=jmdict_id,
        word=word,
        reading=reading,
        romaji=reading,
        meanings=[word],
        jlpt_level="N5",
        conj_class=conj_class,
        is_transitive=is_transitive,
        is_intransitive=not is_transitive,
    )


def _raw_noun(word: str, reading: str, jmdict_id: int) -> dict[str, object]:
    return {
        "id": f"raw-{jmdict_id}",
        "jmdict_id": jmdict_id,
        "word": word,
        "reading": reading,
        "romaji": reading,
        "meanings": [word],
        "pos": ["n"],
        "level": "N5",
    }


def _raw_verb(word: str, reading: str, pos: list[str], jmdict_id: int) -> dict[str, object]:
    return {
        "id": f"raw-{jmdict_id}",
        "jmdict_id": jmdict_id,
        "word": word,
        "reading": reading,
        "romaji": reading,
        "meanings": [word],
        "pos": pos,
        "level": "N5",
    }


def test_intersect_semantic_tags_handles_hierarchy_and_orthogonal_pairs() -> None:
    spec = load_spec(SPEC_ROOT)
    assert intersect_semantic_tags(
        frozenset({"person"}), frozenset({"animate"}), spec.semantic_closures
    ) == ("person",)
    assert intersect_semantic_tags(
        frozenset({"object"}), frozenset({"footwear"}), spec.semantic_closures
    ) == ("footwear",)
    assert intersect_semantic_tags(
        frozenset({"inanimate"}), frozenset({"food"}), spec.semantic_closures
    ) == ("food", "inanimate")
    assert intersect_semantic_tags(
        frozenset({"place"}), frozenset({"food"}), spec.semantic_closures
    ) == ("food", "place")


def test_expand_split_verb_fixed_lexeme_falls_back_to_inline_and_rejects_reading_conflict() -> None:
    spec = load_spec(SPEC_ROOT)
    tmpl = GrammarTemplate.model_validate(
        {
            "id": "fixed-kakeru",
            "written": "NをV",
            "jlpt_level": "N5",
            "topics": ["collocation"],
            "description": "Fixed split verb fallback test",
            "slots": [
                {"id": "obj", "role": "Noun", "valid_subtypes": ["n"], "form": "bare"},
                {"id": "p", "role": "Particle", "surface": "を"},
                {"id": "v", "role": "Fixed", "lexeme": "かける:v1", "form": "nonpast"},
            ],
            "result": {"follows": "v"},
        }
    )
    v1 = _make_verb("v-kak#phone", "かける", "かける")
    v2 = _make_verb("v-kak#glasses", "かける", "かける")
    forms = expand_templates([tmpl], [v1, v2], spec)
    fixed_slot = forms[0].slots[2]
    assert fixed_slot.lexeme_id is None
    assert fixed_slot.lexeme is not None
    assert fixed_slot.lexeme.word == "かける"
    assert fixed_slot.lexeme.reading == "かける"

    v_conflict = _make_verb("v-kak#other", "かける", "べつ")
    with pytest.raises(ValueError, match="conflicting readings"):
        expand_templates([tmpl], [v1, v_conflict], spec)


def test_collocations_discriminate_footwear_upperwear_and_prune_unused_pools(
    tmp_path: Path,
) -> None:
    spec = load_spec(SPEC_ROOT)
    templates_dir = tmp_path / "templates"
    n5_dir = templates_dir / "n5"
    n5_dir.mkdir(parents=True)
    (n5_dir / "colloc.json").write_text(
        json.dumps(
            [
                {
                    "id": "wear-wo-verb",
                    "written": "NをV",
                    "jlpt_level": "N5",
                    "topics": ["collocation"],
                    "description": "Collocated object noun + verb",
                    "slots": [
                        {
                            "id": "obj",
                            "role": "Noun",
                            "valid_subtypes": ["n"],
                            "semantic_tags": ["object"],
                            "collocates_with": {"slot": "verb", "arg": "object"},
                            "allow_nesting": True,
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
                },
                {
                    "id": "bare-noun",
                    "written": "N",
                    "jlpt_level": "N5",
                    "topics": ["noun"],
                    "description": "Nested noun provider",
                    "slots": [
                        {
                            "id": "head",
                            "role": "Noun",
                            "valid_subtypes": ["n"],
                            "semantic_tags": ["footwear"],
                            "form": "bare",
                        }
                    ],
                    "result": {"follows": "head"},
                },
            ]
        ),
        encoding="utf-8",
    )

    raw_vocab = [
        _raw_noun("靴", "くつ", 2000001),
        _raw_noun("シャツ", "シャツ", 2000002),
        _raw_noun("帽子", "ぼうし", 2000003),
        _raw_verb("はく", "はく", ["v5k", "vt"], 1000001),
        _raw_verb("着る", "きる", ["v1", "vt"], 1000002),
        _raw_verb("かぶる", "かぶる", ["v5r", "vt"], 1000003),
        _raw_verb("謎る", "なぞる", ["v5r", "vt"], 1000004),
    ]
    tagger = FixtureLookup(
        {
            "靴": ["footwear"],
            "シャツ": ["upper_wear"],
            "帽子": ["headwear"],
        }
    )
    verb_lookup = FixtureVerbLookup(
        {
            "はく": {"object": ["footwear"]},
            "着る": {"object": ["upper_wear"]},
            "かぶる": {"object": ["headwear"]},
        }
    )

    artifact = build_dataset(
        raw_vocab_entries=raw_vocab,
        templates_dir=templates_dir,
        spec=spec,
        levels=["N5"],
        tagger=tagger,
        verb_lookup=verb_lookup,
    )

    wear_form = next(f for f in artifact.filled.forms if f.template_id == "wear-wo-verb")
    obj_slot = wear_form.slots[0]
    verb_slot = wear_form.slots[2]

    assert obj_slot.vocab_pool_id is None
    assert obj_slot.grammar_pool_id is None
    assert obj_slot.collocations is not None
    assert obj_slot.collocations.driver_slot == "verb"

    assert verb_slot.vocab_pool_id is not None
    driver_ids = set(artifact.filled.vocab_pools[verb_slot.vocab_pool_id].vocab_ids)
    # 謎る has no collocation tags so it must be dropped from the driver verb pool.
    assert driver_ids == {"raw-1000001:verb", "raw-1000002:verb", "raw-1000003:verb"}
    assert set(obj_slot.collocations.by_vocab_id.keys()) == driver_ids

    haku_ref = obj_slot.collocations.by_vocab_id["raw-1000001:verb"]
    assert haku_ref.vocab_pool_id is not None
    assert artifact.filled.vocab_pools[haku_ref.vocab_pool_id].vocab_ids == ["raw-2000001:noun"]
    assert haku_ref.grammar_pool_id is not None
    assert "bare-noun#head=bare" in artifact.filled.grammar_pools[haku_ref.grammar_pool_id].form_ids

    kiru_ref = obj_slot.collocations.by_vocab_id["raw-1000002:verb"]
    assert kiru_ref.vocab_pool_id is not None
    assert artifact.filled.vocab_pools[kiru_ref.vocab_pool_id].vocab_ids == ["raw-2000002:noun"]
    assert kiru_ref.grammar_pool_id is None

    # No orphaned unfiltered noun[n,semantic_tags=object] or noun[any] grammar pools remain.
    assert "noun[n,semantic_tags=object]" not in artifact.filled.vocab_pools
    for gp_id in artifact.filled.grammar_pools:
        assert not gp_id.startswith("noun[any]@")


def test_multi_noun_collocation_and_zero_surviving_verbs_and_skip_semantic_guard(
    tmp_path: Path,
) -> None:
    spec = load_spec(SPEC_ROOT)
    templates_dir = tmp_path / "templates"
    n5_dir = templates_dir / "n5"
    n5_dir.mkdir(parents=True)
    (n5_dir / "multi.json").write_text(
        json.dumps(
            [
                {
                    "id": "person-ga-object-wo-verb",
                    "written": "PがOをV",
                    "jlpt_level": "N5",
                    "topics": ["collocation"],
                    "description": "Two nouns sharing one driver verb",
                    "slots": [
                        {
                            "id": "subj",
                            "role": "Noun",
                            "valid_subtypes": ["n"],
                            "semantic_tags": ["person"],
                            "collocates_with": {"slot": "verb", "arg": "subject"},
                            "allow_nesting": False,
                            "form": "bare",
                        },
                        {"id": "p_ga", "role": "Particle", "surface": "が"},
                        {
                            "id": "obj",
                            "role": "Noun",
                            "valid_subtypes": ["n"],
                            "collocates_with": {"slot": "verb", "arg": "object"},
                            "allow_nesting": False,
                            "form": "bare",
                        },
                        {"id": "p_wo", "role": "Particle", "surface": "を"},
                        {
                            "id": "verb",
                            "role": "Verb",
                            "transitivity": "vt",
                            "allow_nesting": False,
                            "form": "nonpast",
                        },
                    ],
                    "result": {"follows": "verb"},
                }
            ]
        ),
        encoding="utf-8",
    )

    raw_vocab = [
        _raw_noun("先生", "せんせい", 2000010),
        _raw_noun("パン", "パン", 2000011),
        _raw_verb("食べる", "たべる", ["v1", "vt"], 1000010),
        _raw_verb("飲む", "のむ", ["v5m", "vt"], 1000011),
    ]
    tagger = FixtureLookup({"先生": ["person"], "パン": ["food", "inanimate"]})
    # 食べる has both subject=animate (matches person via closure!) and object=food;
    # 飲む lacks drink nouns so its object pool is empty -> 飲む must be dropped!
    verb_lookup = FixtureVerbLookup(
        {
            "食べる": {"subject": ["animate"], "object": ["food"]},
            "飲む": {"subject": ["animate"], "object": ["drink"]},
        }
    )

    artifact = build_dataset(
        raw_vocab_entries=raw_vocab,
        templates_dir=templates_dir,
        spec=spec,
        levels=["N5"],
        tagger=tagger,
        verb_lookup=verb_lookup,
    )
    form = artifact.filled.forms[0]
    assert form.slots[0].collocations is not None
    assert list(form.slots[0].collocations.by_vocab_id.keys()) == ["raw-1000010:verb"]
    assert form.slots[2].collocations is not None
    assert list(form.slots[2].collocations.by_vocab_id.keys()) == ["raw-1000010:verb"]
    # person ∩ animate narrowed to person
    subj_pool_id = form.slots[0].collocations.by_vocab_id["raw-1000010:verb"].vocab_pool_id
    assert subj_pool_id is not None
    assert artifact.filled.vocab_pools[subj_pool_id].constraints["semantic_tags"] == ["person"]

    # Zero surviving verbs raises ValidationIssueError
    with pytest.raises(ValidationIssueError, match="0 surviving"):
        build_dataset(
            raw_vocab_entries=raw_vocab,
            templates_dir=templates_dir,
            spec=spec,
            levels=["N5"],
            tagger=tagger,
            verb_lookup=FixtureVerbLookup({}),
        )

    # Missing semantic/collocation lookup (tagger=None) fails loudly on collocated template
    with pytest.raises(ValidationIssueError, match="semantic|collocation"):
        build_dataset(
            raw_vocab_entries=raw_vocab,
            templates_dir=templates_dir,
            spec=spec,
            levels=["N5"],
            tagger=None,
        )


def test_siblings_do_not_suppress_differently_collocated_forms(tmp_path: Path) -> None:
    spec = load_spec(SPEC_ROOT)
    templates_dir = tmp_path / "templates"
    n5_dir = templates_dir / "n5"
    n5_dir.mkdir(parents=True)
    (n5_dir / "sibs.json").write_text(
        json.dumps(
            [
                {
                    "id": "obj-wo-v",
                    "written": "OをV",
                    "jlpt_level": "N5",
                    "topics": ["collocation"],
                    "description": "Object particle",
                    "slots": [
                        {
                            "id": "n",
                            "role": "Noun",
                            "valid_subtypes": ["n"],
                            "collocates_with": {"slot": "v", "arg": "object"},
                            "allow_nesting": False,
                            "form": "bare",
                        },
                        {"id": "p", "role": "Particle", "surface": "を"},
                        {
                            "id": "v",
                            "role": "Verb",
                            "transitivity": "vt",
                            "allow_nesting": False,
                            "form": "nonpast",
                        },
                    ],
                    "result": {"follows": "v"},
                },
                {
                    "id": "tgt-ni-v",
                    "written": "TにV",
                    "jlpt_level": "N5",
                    "topics": ["collocation"],
                    "description": "Target particle",
                    "slots": [
                        {
                            "id": "n",
                            "role": "Noun",
                            "valid_subtypes": ["n"],
                            "collocates_with": {"slot": "v", "arg": "target"},
                            "allow_nesting": False,
                            "form": "bare",
                        },
                        {"id": "p", "role": "Particle", "surface": "に"},
                        {
                            "id": "v",
                            "role": "Verb",
                            "transitivity": "vt",
                            "allow_nesting": False,
                            "form": "nonpast",
                        },
                    ],
                    "result": {"follows": "v"},
                },
            ]
        ),
        encoding="utf-8",
    )

    raw_vocab = [
        _raw_noun("パン", "パン", 2000020),
        _raw_noun("先生", "せんせい", 2000021),
        _raw_verb("食べる", "たべる", ["v1", "vt"], 1000020),
        _raw_verb("教える", "おしえる", ["v1", "vt"], 1000021),
    ]
    artifact = build_dataset(
        raw_vocab_entries=raw_vocab,
        templates_dir=templates_dir,
        spec=spec,
        levels=["N5"],
        tagger=FixtureLookup({"パン": ["food", "inanimate"], "先生": ["person"]}),
        verb_lookup=FixtureVerbLookup(
            {
                "食べる": {"object": ["food"]},
                "教える": {"target": ["person"]},
            }
        ),
    )
    for form in artifact.filled.forms:
        particle_slot = form.slots[1]
        assert particle_slot.excluded_distractors == []
