from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from luckybenkyou_pipeline.models.vocab import NounRecord, VerbRecord
from luckybenkyou_pipeline.process.verb_collocation_overrides import (
    VerbAddOverride,
    VerbSetOverride,
    VerbSplitOverride,
    VerbSplitSense,
    verb_overrides_from_models,
)
from luckybenkyou_pipeline.process.verb_collocations import (
    FixtureVerbLookup,
    WnJaVerbLookup,
    resolve_verb_collocations,
)
from luckybenkyou_pipeline.spec import load_spec

PIPELINE_ROOT = Path(__file__).resolve().parents[2]
SPEC_ROOT = PIPELINE_ROOT.parent / "spec"


@dataclass
class _StubSynset:
    id: str
    _lemmas: list[str]
    _definition: str
    _hypernyms: list[_StubSynset]
    ili: str | None = None

    def lemmas(self) -> list[str]:
        return self._lemmas

    def definition(self) -> str:
        return self._definition

    def hypernyms(self) -> list[_StubSynset]:
        return self._hypernyms


class _StubWordnet:
    def __init__(self, by_word: dict[tuple[str, str], list[_StubSynset]]) -> None:
        self._by_word = by_word

    def synsets(self, word: str, pos: str = "v") -> list[_StubSynset]:
        return list(self._by_word.get((word, pos), ()))


class _StubExpandWordnet:
    def __init__(self, by_ili: dict[str, _StubSynset]) -> None:
        self._by_ili = by_ili

    def synsets(self, ili: str | None = None, pos: str = "v") -> list[_StubSynset]:
        _ = pos
        if ili is None or ili not in self._by_ili:
            return []
        return [self._by_ili[ili]]


def _make_verb(
    vid: str,
    word: str,
    reading: str,
    meanings: list[str],
    jmdict_id: int = 1000001,
) -> VerbRecord:
    return VerbRecord(
        id=vid,
        openjlpt_id=vid,
        jmdict_id=jmdict_id,
        word=word,
        reading=reading,
        romaji="test",
        meanings=meanings,
        jlpt_level="N5",
        conj_class="v1",
        is_transitive=True,
        is_intransitive=False,
    )


def test_wn_lookup_matches_suru_plus_separator_and_two_letter_gloss_tokens() -> None:
    spec = load_spec(SPEC_ROOT)
    anchor_travel = _StubSynset(
        id="oewn-01839438-v",
        _lemmas=["travel", "go"],
        _definition="change location; move, travel, or proceed",
        _hypernyms=[],
    )
    expand_study = _StubSynset(
        id="oewn-00599310-v",
        _lemmas=["learn", "study"],
        _definition="gain knowledge or skills",
        _hypernyms=[],
    )
    ja_go = _StubSynset(
        id="omw-ja-go",
        _lemmas=["行く"],
        _definition="",
        _hypernyms=[],
        ili="i1",
    )
    ja_study = _StubSynset(
        id="omw-ja-study",
        _lemmas=["勉強+する"],
        _definition="",
        _hypernyms=[],
        ili="i2",
    )
    expand_go = _StubSynset(
        id="oewn-go",
        _lemmas=["go"],
        _definition="go somewhere",
        _hypernyms=[anchor_travel],
    )

    lookup = WnJaVerbLookup.from_wordnets(
        ja_wn=_StubWordnet(
            {
                ("行く", "v"): [ja_go],
                ("勉強+する", "v"): [ja_study],
            }
        ),
        expand_wn=_StubExpandWordnet({"i1": expand_go, "i2": expand_study}),
        anchor_map_path=PIPELINE_ROOT / "config/wn_verb_anchor_map.json",
        spec=spec,
    )

    go_verb = _make_verb("v-go", "行く", "いく", ["to go"])
    assert lookup.lookup(go_verb) == {"destination": ("place",), "transport": ("vehicle",)}

    study_verb = _make_verb("v-study", "勉強する", "べんきょうする", ["to study"])
    assert lookup.lookup(study_verb) == {"object": ("abstract",)}


def test_resolve_verb_collocations_splits_senses_and_tracks_sources() -> None:
    spec = load_spec(SPEC_ROOT)
    noun = NounRecord(
        id="n-1",
        openjlpt_id="n-1",
        jmdict_id=2000001,
        word="水",
        reading="みず",
        romaji="mizu",
        meanings=["water"],
        jlpt_level="N5",
        noun_subtypes=["n"],
        semantic_tags=["drink"],
    )
    v_eat = _make_verb("v-eat", "食べる", "たべる", ["to eat"], jmdict_id=1358280)
    v_split = _make_verb("v-kakeru", "かける", "かける", ["to call", "to wear"], jmdict_id=1207610)
    v_unmapped = _make_verb("v-mystery", "謎る", "なぞる", ["unknown"], jmdict_id=9999999)

    overrides = verb_overrides_from_models(
        [
            VerbAddOverride(
                word="食べる",
                reading="たべる",
                op="add",
                when={"voice": "potential"},
                collocations={"subject": ["food"]},
            ),
            VerbSetOverride(
                word="食べる",
                reading="たべる",
                op="set",
                collocations={"object": ["food"]},
            ),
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
            ),
        ],
        spec,
    )
    lookup = FixtureVerbLookup({"食べる": {"object": ["drink"]}})

    updated_records, table, report = resolve_verb_collocations(
        vocab_records=[noun, v_eat, v_split, v_unmapped],
        lookup=lookup,
        overrides=overrides,
        spec=spec,
    )

    ids = [r.id for r in updated_records]
    assert ids == ["n-1", "v-eat", "v-kakeru#phone", "v-kakeru#glasses", "v-mystery"]
    assert table.tags_for("v-eat", {"voice": "active"}, "object") == frozenset({"food"})
    assert table.tags_for("v-eat", {"voice": "potential"}, "subject") == frozenset({"food"})
    assert table.tags_for("v-kakeru#phone", None, "target") == frozenset({"person"})
    assert table.tags_for("v-kakeru#glasses", None, "object") == frozenset({"eyewear"})
    assert table.tags_for("v-mystery", None, "object") is None
    assert report.total_verbs == 4
    assert report.mapped_verbs == 3
    assert report.unmapped_verbs == 1
    assert report.split_verbs_expanded == 1
    assert report.by_source["override_split"] == 2
