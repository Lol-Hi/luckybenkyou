import json
from pathlib import Path

import pytest
import wn
from wn._config import config as wn_config

from luckybenkyou_pipeline.fetch.wordnet import wn_data_dir
from luckybenkyou_pipeline.models.vocab import NounRecord, VerbRecord
from luckybenkyou_pipeline.process.noun_semantics import (
    FixtureLookup,
    MissingWordNetError,
    WnJaLookup,
    load_anchor_map,
    tag_nouns,
)
from luckybenkyou_pipeline.spec import load_spec

REPO_ROOT = Path(__file__).resolve().parents[3]

_TINY_LMF_XML = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE LexicalResource SYSTEM "http://globalwordnet.github.io/schemas/WN-LMF-1.1.dtd">
<LexicalResource xmlns:dc="https://globalwordnet.github.io/schemas/dc/">
  <Lexicon id="oewn" label="Tiny OEWN" language="en" email="test@example.com"
           license="https://creativecommons.org/licenses/by/4.0/" version="2025">
    <LexicalEntry id="en-dog">
      <Lemma writtenForm="dog" partOfSpeech="n"/>
      <Sense id="en-dog-1" synset="oewn-02086723-n"/>
    </LexicalEntry>
    <LexicalEntry id="en-spy">
      <Lemma writtenForm="spy" partOfSpeech="n"/>
      <Sense id="en-spy-1" synset="oewn-10661153-n"/>
    </LexicalEntry>
    <Synset id="oewn-00015568-n" ili="i35568" partOfSpeech="n">
      <Definition>an animal anchor</Definition>
    </Synset>
    <Synset id="oewn-02086723-n" ili="i46312" partOfSpeech="n">
      <Definition>a domesticated canine</Definition>
      <SynsetRelation relType="hypernym" target="oewn-00015568-n"/>
    </Synset>
    <Synset id="oewn-00007846-n" ili="i35562" partOfSpeech="n">
      <Definition>a person anchor</Definition>
    </Synset>
    <Synset id="oewn-10661153-n" ili="i93207" partOfSpeech="n">
      <Definition>an undercover agent</Definition>
      <SynsetRelation relType="hypernym" target="oewn-00007846-n"/>
    </Synset>
  </Lexicon>
  <Lexicon id="omw-ja" label="Tiny WN-JA" language="ja" email="test@example.com"
           license="https://wordnet.princeton.edu/license-and-commercial-use" version="1.4">
    <LexicalEntry id="ja-dog">
      <Lemma writtenForm="犬" partOfSpeech="n"/>
      <Sense id="ja-dog-1" synset="omw-ja-dog-n"/>
      <Sense id="ja-dog-2" synset="omw-ja-spy-n"/>
    </LexicalEntry>
    <Synset id="omw-ja-dog-n" ili="i46312" partOfSpeech="n"/>
    <Synset id="omw-ja-spy-n" ili="i93207" partOfSpeech="n"/>
  </Lexicon>
</LexicalResource>
"""


def _noun(vid: str, word: str, reading: str, meanings: list[str]) -> NounRecord:
    return NounRecord(
        id=vid,
        openjlpt_id=vid.split(":")[0],
        jmdict_id=1,
        word=word,
        reading=reading,
        romaji="x",
        meanings=meanings,
        conj_class="n",
        jlpt_level="N5",
        noun_subtypes=["n"],
    )


def test_tag_nouns_expands_closures_enforces_animacy_and_sorts_deterministically() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    lookup = FixtureLookup(
        {
            "犬": ["animate"],
            "先生": ["person"],
            "りんご": ["food", "inanimate"],
            "靴": ["footwear"],
            "魚": ["animate", "food", "inanimate"],
            "謎": ["object"],  # object implies inanimate -> valid!
            "不明": [],  # zero animacy -> unmatched
        }
    )
    verb = VerbRecord(
        id="v1:verb",
        openjlpt_id="v1",
        jmdict_id=2,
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
        _noun("n1:noun", "犬", "いぬ", ["dog"]),
        _noun("n2:noun", "先生", "せんせい", ["teacher"]),
        _noun("n3:noun", "りんご", "りんご", ["apple"]),
        _noun("n4:noun", "靴", "くつ", ["shoe"]),
        _noun("n5:noun", "魚", "さかな", ["fish"]),
        _noun("n6:noun", "不明", "ふめい", ["unknown"]),
        verb,
    ]
    tagged, report = tag_nouns(records, lookup, spec)
    by_id = {r.id: r for r in tagged}

    assert isinstance(by_id["n1:noun"], NounRecord)
    assert by_id["n1:noun"].semantic_tags == ["animate"]
    assert isinstance(by_id["n2:noun"], NounRecord)
    assert by_id["n2:noun"].semantic_tags == ["animate", "person"]
    assert isinstance(by_id["n3:noun"], NounRecord)
    assert by_id["n3:noun"].semantic_tags == ["food", "inanimate"]
    assert isinstance(by_id["n4:noun"], NounRecord)
    assert by_id["n4:noun"].semantic_tags == ["footwear", "inanimate", "object"]
    assert isinstance(by_id["n5:noun"], NounRecord)
    assert by_id["n5:noun"].semantic_tags == []
    assert isinstance(by_id["n6:noun"], NounRecord)
    assert by_id["n6:noun"].semantic_tags == []
    assert by_id["v1:verb"] == verb

    assert report.total_nouns == 6
    assert report.tagged_nouns == 4
    assert report.conflict_nouns == ("n5:noun",)
    assert report.unmatched_nouns == ("n6:noun",)


def test_tag_nouns_rejects_unknown_tag_from_lookup() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    lookup = FixtureLookup({"犬": ["not_a_real_tag"]})
    with pytest.raises(ValueError, match="unknown tag"):
        tag_nouns([_noun("n1:noun", "犬", "いぬ", ["dog"])], lookup, spec)


def test_load_anchor_map_rejects_unknown_tag(tmp_path: Path) -> None:
    spec = load_spec(REPO_ROOT / "spec")
    bad_map = tmp_path / "bad_anchors.json"
    bad_map.write_text(
        json.dumps({"version": 1, "anchors": {"oewn-00000001-n": ["bogus"]}}),
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="unknown semantic tag"):
        load_anchor_map(bad_map, spec.semantic_tags)


def test_wn_ja_lookup_offline_lmf_and_data_dir_isolation(tmp_path: Path) -> None:
    spec = load_spec(REPO_ROOT / "spec")
    wn_dir = tmp_path / "wn"
    wn_dir.mkdir()
    lmf_path = tmp_path / "tiny.xml"
    lmf_path.write_text(_TINY_LMF_XML, encoding="utf-8")

    with wn_data_dir(wn_dir):
        wn.add(lmf_path)

    anchor_map = tmp_path / "anchors.json"
    anchor_map.write_text(
        json.dumps(
            {
                "version": 1,
                "anchors": {
                    "oewn-00015568-n": ["animate"],
                    "oewn-00007846-n": ["person"],
                },
            }
        ),
        encoding="utf-8",
    )
    lookup = WnJaLookup(wn_dir=wn_dir, spec=spec, anchor_map_path=anchor_map)

    # Redirect global wn_config.data_directory to an unrelated empty directory before lookup()
    # to prove WnJaLookup isolates every query rather than leaking global state.
    other_dir = tmp_path / "empty_other"
    other_dir.mkdir()
    with wn_data_dir(other_dir):
        # Gloss filter ("dog") picks oewn-02086723-n -> animate, excluding "spy" -> person
        tags = lookup.lookup("犬", "いぬ", ["dog", "canine"])
        assert tags == frozenset({"animate"})
        assert wn_config.data_directory == other_dir


def test_wn_ja_lookup_raises_when_lexicons_missing(tmp_path: Path) -> None:
    spec = load_spec(REPO_ROOT / "spec")
    empty_wn = tmp_path / "empty_wn"
    empty_wn.mkdir()
    with pytest.raises(MissingWordNetError, match="run `pipeline fetch`"):
        WnJaLookup(wn_dir=empty_wn, spec=spec)
