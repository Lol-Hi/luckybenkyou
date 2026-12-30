from __future__ import annotations

import json
from pathlib import Path

import pytest

from luckybenkyou_pipeline.process.verb_collocation_overrides import (
    VerbAddOverride,
    VerbRemoveOverride,
    VerbSetOverride,
    VerbSplitOverride,
    VerbSplitSense,
    load_verb_overrides,
    verb_overrides_from_models,
)
from luckybenkyou_pipeline.spec import load_spec

PIPELINE_ROOT = Path(__file__).resolve().parents[2]
SPEC_ROOT = PIPELINE_ROOT.parent / "spec"


def test_real_verb_overrides_and_anchor_map_validate_against_spec() -> None:
    spec = load_spec(SPEC_ROOT)
    table = load_verb_overrides(PIPELINE_ROOT / "config/verb_collocation_overrides.json", spec)
    assert table.count > 0
    assert len(table.sha256) == 64

    anchor_raw = json.loads(
        (PIPELINE_ROOT / "config/wn_verb_anchor_map.json").read_text(encoding="utf-8")
    )
    anchors = anchor_raw["anchors"]
    assert anchors
    for syn_id, arg_map in anchors.items():
        assert syn_id.startswith("oewn-")
        assert arg_map
        for arg, tags in arg_map.items():
            assert arg in spec.collocation_args
            assert tags
            assert set(tags) <= spec.semantic_tags


def test_set_add_remove_and_when_reserved_voice_apply_cleanly() -> None:
    spec = load_spec(SPEC_ROOT)
    table = verb_overrides_from_models(
        [
            VerbSetOverride(
                word="食べる",
                reading="たべる",
                op="set",
                collocations={"object": ["food"]},
            ),
            VerbAddOverride(
                word="食べる",
                reading="たべる",
                op="add",
                when={"voice": "potential"},
                collocations={"subject": ["food"]},
            ),
            VerbRemoveOverride(
                word="飲む",
                reading="のむ",
                op="remove",
                collocations={"object": ["food"]},
            ),
        ],
        spec,
    )
    base = table.apply_for_verb(
        word="食べる",
        reading="たべる",
        jmdict_id=1358280,
        wn_tags={"object": ("drink",)},
        driver_features={"tense": "nonpast", "polarity": "aff", "voice": "active"},
    )
    assert base == {"object": frozenset({"food"})}

    potential = table.apply_for_verb(
        word="食べる",
        reading="たべる",
        jmdict_id=1358280,
        wn_tags={"object": ("drink",)},
        driver_features={"tense": "nonpast", "polarity": "aff", "voice": "potential"},
    )
    assert potential == {"object": frozenset({"food"}), "subject": frozenset({"food"})}

    removed = table.apply_for_verb(
        word="飲む",
        reading="のむ",
        jmdict_id=1169870,
        wn_tags={"object": ("drink", "food")},
        driver_features={"tense": "nonpast"},
    )
    assert removed == {"object": frozenset({"drink"})}


def test_split_override_validates_and_registers_split_rule() -> None:
    spec = load_spec(SPEC_ROOT)
    table = verb_overrides_from_models(
        [
            VerbSplitOverride(
                word="かける",
                reading="かける",
                op="split",
                senses=[
                    VerbSplitSense(
                        sense="phone",
                        meanings=["to call by phone"],
                        collocations={"target": ["person"]},
                    ),
                    VerbSplitSense(
                        sense="glasses",
                        meanings=["to put on glasses"],
                        collocations={"object": ["eyewear"]},
                    ),
                ],
            )
        ],
        spec,
    )
    assert len(table.split_rules) == 1
    assert table.split_rules[0].senses[0].sense == "phone"


def test_rejects_invalid_arg_tag_and_when_values() -> None:
    spec = load_spec(SPEC_ROOT)
    with pytest.raises(ValueError, match="collocation arg"):
        verb_overrides_from_models(
            [
                VerbSetOverride(
                    word="食べる",
                    reading="たべる",
                    op="set",
                    collocations={"instrument": ["food"]},
                )
            ],
            spec,
        )
    with pytest.raises(ValueError, match="semantic tag"):
        verb_overrides_from_models(
            [
                VerbSetOverride(
                    word="食べる",
                    reading="たべる",
                    op="set",
                    collocations={"object": ["not_a_tag"]},
                )
            ],
            spec,
        )
    with pytest.raises(ValueError, match="when"):
        verb_overrides_from_models(
            [
                VerbSetOverride(
                    word="食べる",
                    reading="たべる",
                    op="set",
                    when={"voice": "bogus_voice"},
                    collocations={"object": ["food"]},
                )
            ],
            spec,
        )


def test_rejects_duplicate_keys_mixed_split_mixed_scope_and_ambiguous_when() -> None:
    spec = load_spec(SPEC_ROOT)

    with pytest.raises(ValueError, match="Duplicate"):
        verb_overrides_from_models(
            [
                VerbSetOverride(
                    word="食べる",
                    reading="たべる",
                    op="set",
                    when={"tense": "nonpast"},
                    collocations={"object": ["food"]},
                ),
                VerbAddOverride(
                    word="食べる",
                    reading="たべる",
                    op="add",
                    when={"tense": "nonpast"},
                    collocations={"location": ["place"]},
                ),
            ],
            spec,
        )

    with pytest.raises(ValueError, match="split"):
        verb_overrides_from_models(
            [
                VerbSplitOverride(
                    word="かける",
                    reading="かける",
                    op="split",
                    senses=[
                        VerbSplitSense(
                            sense="phone",
                            meanings=["call"],
                            collocations={"target": ["person"]},
                        ),
                        VerbSplitSense(
                            sense="glasses",
                            meanings=["wear"],
                            collocations={"object": ["eyewear"]},
                        ),
                    ],
                ),
                VerbSetOverride(
                    word="かける",
                    reading="かける",
                    op="set",
                    collocations={"target": ["person"]},
                ),
            ],
            spec,
        )

    with pytest.raises(ValueError, match="jmdict_id"):
        verb_overrides_from_models(
            [
                VerbSetOverride(
                    word="いる",
                    reading="いる",
                    jmdict_id=1577980,
                    op="set",
                    collocations={"subject": ["animate"]},
                ),
                VerbSetOverride(
                    word="いる",
                    reading="いる",
                    op="set",
                    collocations={"object": ["object"]},
                ),
            ],
            spec,
        )

    ambiguous = verb_overrides_from_models(
        [
            VerbAddOverride(
                word="食べる",
                reading="たべる",
                op="add",
                when={"tense": "nonpast"},
                collocations={"location": ["place"]},
            ),
            VerbAddOverride(
                word="食べる",
                reading="たべる",
                op="add",
                when={"polarity": "aff"},
                collocations={"target": ["person"]},
            ),
        ],
        spec,
    )
    with pytest.raises(ValueError, match="Ambiguous"):
        ambiguous.apply_for_verb(
            word="食べる",
            reading="たべる",
            jmdict_id=1358280,
            wn_tags={"object": ("food",)},
            driver_features={"tense": "nonpast", "polarity": "aff"},
        )
