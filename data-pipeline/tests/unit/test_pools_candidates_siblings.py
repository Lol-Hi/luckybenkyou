import json
from pathlib import Path

from luckybenkyou_pipeline.models.template import GrammarTemplate
from luckybenkyou_pipeline.models.vocab import VocabRecord
from luckybenkyou_pipeline.process.expand import expand_templates
from luckybenkyou_pipeline.process.grammar_pools import populate_grammar_pools
from luckybenkyou_pipeline.process.noun_semantics import FixtureLookup, tag_nouns
from luckybenkyou_pipeline.process.siblings import populate_excluded_distractors
from luckybenkyou_pipeline.process.vocab import normalize_vocab
from luckybenkyou_pipeline.process.vocab_pools import build_vocab_pools
from luckybenkyou_pipeline.spec import LoadedSpec, load_spec

REPO_ROOT = Path(__file__).resolve().parents[3]
FIXTURE_PATH = Path(__file__).resolve().parents[1] / "fixtures/openjlpt-n5-sample.json"
FROZEN_TEMPLATES_PATH = (
    Path(__file__).resolve().parents[1] / "fixtures/templates-frozen-n5/core.json"
)


def _load_templates() -> list[GrammarTemplate]:
    raw = json.loads(FROZEN_TEMPLATES_PATH.read_text(encoding="utf-8"))
    return [GrammarTemplate.model_validate(t) for t in raw]


def _tagged_vocab(spec: LoadedSpec) -> list[VocabRecord]:
    raw_vocab = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    vocab = normalize_vocab(raw_vocab)
    lookup = FixtureLookup(
        {
            "先生": ["person"],
            "家": ["place"],
            "青": ["object"],
            "赤": ["object"],
            "あれ": ["object"],
        }
    )
    tagged, _ = tag_nouns(vocab, lookup, spec)
    return tagged


def test_build_vocab_pools_deduplicates_and_filters_correctly() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    vocab = _tagged_vocab(spec)
    templates = _load_templates()

    pools = build_vocab_pools(templates, vocab)

    assert set(pools.keys()) == {
        "noun[n|pn,semantic_tags=person]",
        "noun[n,semantic_tags=person]",
        "noun[n|pn,semantic_tags=person|place]",
        "noun[n,semantic_tags=object]",
        "noun[n|pn,semantic_tags=object]",
        "noun[n|pn,semantic_tags=animate|inanimate]",
        "verb[vt]",
        "verb[any]",
        "adj[any]",
    }

    # noun[n,semantic_tags=object] includes n ('青', '赤'), excludes pn ('あれ') and num ('一')
    assert pools["noun[n,semantic_tags=object]"].vocab_ids == ["2dacb910b2:noun", "ebec658463:noun"]
    assert "d727a76b22:noun" in pools["noun[n|pn,semantic_tags=object]"].vocab_ids
    assert "9d8f862791:noun" not in pools["noun[n|pn,semantic_tags=object]"].vocab_ids

    # verb[vt] includes vt and vt+vi and vs+vt, excludes vi-only and suru
    vt_ids = set(pools["verb[vt]"].vocab_ids)
    assert {"321963ed35:verb", "3464318c23:verb", "ce8facdf69:verb", "cb29ccdd2a:verb"} == vt_ids

    # verb[any] includes all verbs including suru (no vt/vi flags)
    assert "c4cdc162d7:verb" in pools["verb[any]"].vocab_ids
    assert "ada066edfd:verb" in pools["verb[any]"].vocab_ids


def test_populate_grammar_pools_deduplicates_and_bounds_jlpt() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    vocab = _tagged_vocab(spec)
    templates = _load_templates()

    pools = build_vocab_pools(templates, vocab)
    forms = expand_templates(templates, vocab, spec)
    template_levels = {t.id: t.jlpt_level for t in templates}
    populated, grammar_pools = populate_grammar_pools(
        forms,
        pools,
        template_levels,
        tag_closures=spec.semantic_closures,
    )
    by_id = {f.id: f for f in populated}

    # n1-no-n2 n1 accepts person|place (matches n1-wa-n2#bare), n2 accepts object
    no_bare = by_id["n1-no-n2#n1=bare|n2=bare"]
    assert no_bare.slots[0].grammar_pool_id == "noun[n|pn,semantic_tags=person|place]@bare@N5"
    assert no_bare.slots[2].grammar_pool_id == "noun[n,semantic_tags=object]@bare@N5"
    n1_cands = set(grammar_pools[no_bare.slots[0].grammar_pool_id].form_ids)
    assert "n1-wa-n2#n1=bare|n2=bare" in n1_cands
    assert "n1-wa-n2#n1=bare|n2=pred.nonpast.aff.plain" not in n1_cands
    n2_cands = set(grammar_pools[no_bare.slots[2].grammar_pool_id].form_ids)
    assert "n1-no-n2#n1=bare|n2=bare" in n2_cands
    assert "n1-wa-n2#n1=bare|n2=bare" not in n2_cands

    # Deduplication across templates sharing (role, constraints, bundle_id, max_jlpt_level)
    wa_bare = by_id["n1-wa-n2#n1=bare|n2=bare"]
    assert wa_bare.slots[0].grammar_pool_id == "noun[n|pn,semantic_tags=person]@bare@N5"

    # v-hou-ga-ii v1 requires attr.past.aff.active -> empty -> grammar_pool_id is None
    v_hou = by_id["v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite"]
    assert v_hou.slots[0].grammar_pool_id is None

    # n1-wa-adj1 adj1 matches v-hou-ga-ii with identical bundle_id
    wa_adj_polite = by_id["n1-wa-adj1#n1=bare|adj1=pred.nonpast.aff.polite"]
    assert wa_adj_polite.slots[2].grammar_pool_id == "adj[any]@pred.nonpast.aff.polite@N5"
    adj1_cands = set(grammar_pools[wa_adj_polite.slots[2].grammar_pool_id].form_ids)
    assert "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite" in adj1_cands
    assert "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.plain" not in adj1_cands

    # JLPT boundary: N4 outer slot includes N5 & N4 forms; N5 outer slot excludes N4 forms
    n4_tmpl = templates[3].model_copy(update={"id": "n4-no-n2", "jlpt_level": "N4"})
    all_templates = [*templates, n4_tmpl]
    all_pools = build_vocab_pools(all_templates, vocab)
    all_forms = expand_templates(all_templates, vocab, spec)
    all_levels = {t.id: t.jlpt_level for t in all_templates}
    _, bounded_gps = populate_grammar_pools(
        all_forms,
        all_pools,
        all_levels,
        tag_closures=spec.semantic_closures,
    )
    n5_obj_pool = bounded_gps["noun[n,semantic_tags=object]@bare@N5"].form_ids
    n4_obj_pool = bounded_gps["noun[n,semantic_tags=object]@bare@N4"].form_ids
    assert "n4-no-n2#n1=bare|n2=bare" not in n5_obj_pool
    assert "n4-no-n2#n1=bare|n2=bare" in n4_obj_pool
    assert "n1-no-n2#n1=bare|n2=bare" in n4_obj_pool


def test_populate_excluded_distractors_detects_particle_siblings() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    templates = _load_templates()
    forms = expand_templates(templates, [], spec)
    forms_with_siblings = populate_excluded_distractors(forms)
    by_id = {f.id: f for f in forms_with_siblings}

    wa_n2 = by_id["n1-wa-n2#n1=bare|n2=bare"]
    assert wa_n2.slots[1].excluded_distractors == ["が", "も"]

    wa_adj = by_id["n1-wa-adj1#n1=bare|adj1=pred.nonpast.aff.plain"]
    assert wa_adj.slots[1].excluded_distractors == ["が"]

    ga_adj = by_id["n1-ga-adj1#n1=bare|adj1=pred.nonpast.aff.plain"]
    assert ga_adj.slots[1].excluded_distractors == ["は"]

    wo_v1 = by_id["n1-wo-v1#n1=bare|v1=pred.nonpast.aff.plain.active"]
    assert wo_v1.slots[1].excluded_distractors == []


def test_populate_grammar_pools_clears_no_nesting_slots_and_omits_orphaned_pools() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    vocab = _tagged_vocab(spec)
    templates = _load_templates()

    pools = build_vocab_pools(templates, vocab)
    forms = expand_templates(templates, vocab, spec)
    # Pre-populate n1 with a stale grammar_pool_id to prove no_nesting_slots clears it explicitly.
    no_bare = next(f for f in forms if f.id == "n1-no-n2#n1=bare|n2=bare")
    stale_slot = no_bare.slots[0].model_copy(update={"grammar_pool_id": "stale@pool@N5"})
    no_bare_stale = no_bare.model_copy(update={"slots": [stale_slot, *no_bare.slots[1:]]})

    template_levels = {t.id: t.jlpt_level for t in templates}
    populated, grammar_pools = populate_grammar_pools(
        [no_bare_stale],
        pools,
        template_levels,
        tag_closures=spec.semantic_closures,
        no_nesting_slots={("n1-no-n2", "n1")},
    )
    assert populated[0].slots[0].grammar_pool_id is None
    assert populated[0].slots[2].grammar_pool_id == "noun[n,semantic_tags=object]@bare@N5"
    # n1 was the only slot needing person|place@bare@N5, so it must not be an orphan pool.
    assert "noun[n|pn,semantic_tags=person|place]@bare@N5" not in grammar_pools
    assert "noun[n,semantic_tags=object]@bare@N5" in grammar_pools
