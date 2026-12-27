from luckybenkyou_pipeline.models.filled import ExpandedResult, FeatureBundle
from luckybenkyou_pipeline.models.vocab import (
    AdjectiveRecord,
    AdverbRecord,
    NounRecord,
    VerbRecord,
)
from luckybenkyou_pipeline.process.matching import (
    format_constraint_key,
    grammar_pool_id,
    jlpt_at_most,
    matches_constraints,
    traits_from_result,
    traits_from_vocab,
)


def _noun_vocab(subtypes: list[str]) -> NounRecord:
    return NounRecord(
        id="n1:noun",
        openjlpt_id="n1",
        jmdict_id=1,
        word="青",
        reading="あお",
        romaji="ao",
        meanings=["blue"],
        conj_class="n",
        jlpt_level="N5",
        noun_subtypes=subtypes,  # type: ignore[arg-type]
    )


def _verb_vocab(*, vt: bool, vi: bool) -> VerbRecord:
    return VerbRecord(
        id="v1:verb",
        openjlpt_id="v1",
        jmdict_id=2,
        word="開ける",
        reading="あける",
        romaji="akeru",
        meanings=["to open"],
        conj_class="v1",
        jlpt_level="N5",
        is_transitive=vt,
        is_intransitive=vi,
    )


def test_jlpt_at_most_orders_n5_through_n1() -> None:
    assert jlpt_at_most("N5", "N5") is True
    assert jlpt_at_most("N5", "N4") is True
    assert jlpt_at_most("N4", "N4") is True
    assert jlpt_at_most("N4", "N5") is False
    assert jlpt_at_most("N1", "N2") is False
    assert jlpt_at_most("N2", "N1") is True


def test_matches_constraints_for_vocab_roles() -> None:
    # Multi-subtype noun matches any_of
    multi_noun = traits_from_vocab(_noun_vocab(["n", "n-suf"]))
    assert matches_constraints(multi_noun, "Noun", {"valid_subtypes": ["n"]}) is True
    assert matches_constraints(multi_noun, "Noun", {"valid_subtypes": ["pn"]}) is False
    assert matches_constraints(multi_noun, "Verb", {"transitivity": "any"}) is False

    # Verbs: vt, vi, vt+vi, and unmarked suru (neither vt nor vi)
    vt_vi = traits_from_vocab(_verb_vocab(vt=True, vi=True))
    unmarked = traits_from_vocab(_verb_vocab(vt=False, vi=False))
    assert matches_constraints(vt_vi, "Verb", {"transitivity": "vt"}) is True
    assert matches_constraints(vt_vi, "Verb", {"transitivity": "vi"}) is True
    assert matches_constraints(unmarked, "Verb", {"transitivity": "any"}) is True
    assert matches_constraints(unmarked, "Verb", {"transitivity": "vt"}) is False

    # Adjectives & Adverbs
    adj_i = traits_from_vocab(
        AdjectiveRecord(
            id="a1:adj",
            openjlpt_id="a1",
            jmdict_id=3,
            word="青い",
            reading="あおい",
            romaji="aoi",
            meanings=["blue"],
            conj_class="adj-i",
            jlpt_level="N5",
        )
    )
    assert matches_constraints(adj_i, "Adjective", {}) is True
    assert matches_constraints(adj_i, "Adjective", {"adj_classes": ["adj-i"]}) is True
    assert matches_constraints(adj_i, "Adjective", {"adj_classes": ["adj-na"]}) is False

    adv = traits_from_vocab(
        AdverbRecord(
            id="adv1:adv",
            openjlpt_id="adv1",
            jmdict_id=4,
            word="いかが",
            reading="いかが",
            romaji="ikaga",
            meanings=["how"],
            conj_class="adv",
            jlpt_level="N5",
        )
    )
    assert matches_constraints(adv, "Adverb", {}) is True


def test_matches_constraints_for_expanded_results_avoids_vacuous_all_of() -> None:
    # Noun with constraints=None defaults to {"n"}
    noun_default = traits_from_result(
        ExpandedResult(
            role="Noun",
            features=FeatureBundle(shape="bare"),
            bundle_id="bare",
            constraints=None,
        )
    )
    assert matches_constraints(noun_default, "Noun", {"valid_subtypes": ["n"]}) is True
    assert matches_constraints(noun_default, "Noun", {"valid_subtypes": ["n", "pn"]}) is True
    assert matches_constraints(noun_default, "Noun", {"valid_subtypes": ["pn"]}) is False

    # v-hou-ga-ii (FixedLexemeSlot ii) produces Adjective with constraints=None
    adj_none = traits_from_result(
        ExpandedResult(
            role="Adjective",
            head="ii",
            features=FeatureBundle(
                shape="predicative", tense="nonpast", polarity="aff", politeness="polite"
            ),
            bundle_id="pred.nonpast.aff.polite",
            constraints=None,
        )
    )
    assert matches_constraints(adj_none, "Adjective", {}) is True
    assert matches_constraints(adj_none, "Adjective", {"adj_classes": ["adj-na"]}) is False

    # Verb with constraints=None must match verb[any] and reject verb[vt]
    verb_none = traits_from_result(
        ExpandedResult(
            role="Verb",
            features=FeatureBundle(
                shape="predicative",
                tense="nonpast",
                polarity="aff",
                politeness="plain",
                voice="active",
            ),
            bundle_id="pred.nonpast.aff.plain.active",
            constraints=None,
        )
    )
    assert matches_constraints(verb_none, "Verb", {"transitivity": "any"}) is True
    assert matches_constraints(verb_none, "Verb", {"transitivity": "vt"}) is False

    # Verb with transitivity="any" matches verb[any] and rejects verb[vt]
    verb_any = traits_from_result(
        ExpandedResult(
            role="Verb",
            features=FeatureBundle(
                shape="predicative",
                tense="nonpast",
                polarity="aff",
                politeness="plain",
                voice="active",
            ),
            bundle_id="pred.nonpast.aff.plain.active",
            constraints={"transitivity": "any"},
        )
    )
    assert matches_constraints(verb_any, "Verb", {"transitivity": "any"}) is True
    assert matches_constraints(verb_any, "Verb", {"transitivity": "vt"}) is False


def test_format_constraint_key_and_grammar_pool_id_extensible() -> None:
    assert format_constraint_key("Noun", {"valid_subtypes": ["pn", "n"]}) == "noun[n|pn]"
    assert format_constraint_key("Noun", {"valid_subtypes": ["n"]}) == "noun[n]"
    assert format_constraint_key("Noun", {}) == "noun[any]"
    assert format_constraint_key("Verb", {"transitivity": "vt"}) == "verb[vt]"
    assert format_constraint_key("Verb", {}) == "verb[any]"
    assert (
        format_constraint_key("Adjective", {"adj_classes": ["adj-na", "adj-i"]})
        == "adj[adj-i|adj-na]"
    )
    assert format_constraint_key("Adjective", {}) == "adj[any]"
    assert format_constraint_key("Adverb", {}) == "adv[any]"

    # Extra sorted keys append deterministically
    ext = format_constraint_key(
        "Noun",
        {"valid_subtypes": ["n"], "semantic_tags": ["food", "drink"], "jlpt_level": "N5"},
    )
    assert ext == "noun[n,jlpt_level=N5,semantic_tags=drink|food]"

    assert (
        grammar_pool_id("Noun", {"valid_subtypes": ["n", "pn"]}, "bare", "N5")
        == "noun[n|pn]@bare@N5"
    )
    assert (
        grammar_pool_id("Noun", {"valid_subtypes": ["n"], "semantic_tags": ["food"]}, "bare", "N5")
        == "noun[n,semantic_tags=food]@bare@N5"
    )


def test_matches_constraints_semantic_tags_vocab_and_results() -> None:
    closures = {
        "animate": frozenset({"animate"}),
        "inanimate": frozenset({"inanimate"}),
        "person": frozenset({"person", "animate"}),
        "food": frozenset({"food"}),
    }

    tagged_noun = traits_from_vocab(
        NounRecord(
            id="n1:noun",
            openjlpt_id="n1",
            jmdict_id=1,
            word="先生",
            reading="せんせい",
            romaji="sensei",
            meanings=["teacher"],
            conj_class="n",
            jlpt_level="N5",
            noun_subtypes=["n"],
            semantic_tags=["animate", "person"],
        )
    )
    untagged_noun = traits_from_vocab(_noun_vocab(["n"]))

    # any_of vocab matching, fail-closed on untagged
    assert matches_constraints(tagged_noun, "Noun", {"semantic_tags": ["person"]}) is True
    assert matches_constraints(tagged_noun, "Noun", {"semantic_tags": ["food"]}) is False
    assert matches_constraints(untagged_noun, "Noun", {"semantic_tags": ["animate"]}) is False

    # C4 regression: semantic_tags still enforced when valid_subtypes is omitted
    assert matches_constraints(untagged_noun, "Noun", {"semantic_tags": ["food"]}) is False
    assert matches_constraints(tagged_noun, "Noun", {"semantic_tags": ["animate"]}) is True

    # all_of result matching with taxonomy entailment + C5 fail-closed on untagged result
    person_res = traits_from_result(
        ExpandedResult(
            role="Noun",
            features=FeatureBundle(shape="bare"),
            bundle_id="bare",
            constraints={"valid_subtypes": ["n"], "semantic_tags": ["person"]},
        )
    )
    animate_res = traits_from_result(
        ExpandedResult(
            role="Noun",
            features=FeatureBundle(shape="bare"),
            bundle_id="bare",
            constraints={"valid_subtypes": ["n"], "semantic_tags": ["animate"]},
        )
    )
    untagged_res = traits_from_result(
        ExpandedResult(
            role="Noun",
            features=FeatureBundle(shape="bare"),
            bundle_id="bare",
            constraints={"valid_subtypes": ["n"]},
        )
    )

    assert (
        matches_constraints(
            person_res,
            "Noun",
            {"valid_subtypes": ["n"], "semantic_tags": ["animate"]},
            tag_closures=closures,
        )
        is True
    )
    assert (
        matches_constraints(
            person_res,
            "Noun",
            {"valid_subtypes": ["n"], "semantic_tags": ["person"]},
            tag_closures=closures,
        )
        is True
    )
    assert (
        matches_constraints(
            animate_res,
            "Noun",
            {"valid_subtypes": ["n"], "semantic_tags": ["person"]},
            tag_closures=closures,
        )
        is False
    )
    assert (
        matches_constraints(
            untagged_res,
            "Noun",
            {"valid_subtypes": ["n"], "semantic_tags": ["animate"]},
            tag_closures=closures,
        )
        is False
    )
