import json
from pathlib import Path

from luckybenkyou_pipeline.models.template import GrammarTemplate
from luckybenkyou_pipeline.process.candidates import populate_grammar_candidates
from luckybenkyou_pipeline.process.expand import expand_templates
from luckybenkyou_pipeline.process.pools import build_candidate_pools
from luckybenkyou_pipeline.process.siblings import populate_excluded_distractors
from luckybenkyou_pipeline.process.vocab import normalize_vocab
from luckybenkyou_pipeline.spec import load_spec

REPO_ROOT = Path(__file__).resolve().parents[3]
FIXTURE_PATH = Path(__file__).resolve().parents[1] / "fixtures/openjlpt-n5-sample.json"


def _load_templates() -> list[GrammarTemplate]:
    raw = json.loads((REPO_ROOT / "spec/examples/n5-templates.json").read_text(encoding="utf-8"))
    return [GrammarTemplate.model_validate(t) for t in raw]


def test_build_candidate_pools_deduplicates_and_filters_correctly() -> None:
    raw_vocab = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    vocab = normalize_vocab(raw_vocab)
    templates = _load_templates()

    pools = build_candidate_pools(templates, vocab)

    assert set(pools.keys()) == {"noun[n|pn]", "noun[n]", "verb[vt]", "verb[any]", "adj[any]"}

    # noun[n] includes n and multi-subtype ['n', 'n-suf'], excludes pn and num
    assert "ebec658463:noun" in pools["noun[n]"].vocab_ids
    assert "sensei0001:noun" in pools["noun[n]"].vocab_ids
    assert "d727a76b22:noun" not in pools["noun[n]"].vocab_ids
    assert "9d8f862791:noun" not in pools["noun[n]"].vocab_ids

    # noun[n|pn] includes pn as well
    assert "d727a76b22:noun" in pools["noun[n|pn]"].vocab_ids
    assert "9d8f862791:noun" not in pools["noun[n|pn]"].vocab_ids

    # verb[vt] includes vt and vt+vi and vs+vt, excludes vi-only and suru
    vt_ids = set(pools["verb[vt]"].vocab_ids)
    assert {"321963ed35:verb", "3464318c23:verb", "ce8facdf69:verb", "cb29ccdd2a:verb"} == vt_ids

    # verb[any] includes all verbs including suru (no vt/vi flags)
    assert "c4cdc162d7:verb" in pools["verb[any]"].vocab_ids
    assert "ada066edfd:verb" in pools["verb[any]"].vocab_ids


def test_populate_grammar_candidates_is_feature_aware() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    raw_vocab = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    vocab = normalize_vocab(raw_vocab)
    templates = _load_templates()

    pools = build_candidate_pools(templates, vocab)
    forms = expand_templates(templates, vocab, spec)
    populated = populate_grammar_candidates(forms, pools)
    by_id = {f.id: f for f in populated}

    # n1-no-n2#n1=bare|n2=bare has bare result; n1-no-n2#n1=bare|n2=pred.nonpast.aff.plain does NOT
    no_bare = by_id["n1-no-n2#n1=bare|n2=bare"]
    n1_cands = set(no_bare.slots[0].grammar_candidates or [])
    assert "n1-no-n2#n1=bare|n2=bare" in n1_cands
    assert "n1-wa-n2#n1=bare|n2=bare" in n1_cands
    assert "n1-no-n2#n1=bare|n2=pred.nonpast.aff.plain" not in n1_cands
    assert "n1-wa-n2#n1=bare|n2=pred.nonpast.aff.plain" not in n1_cands

    # v-hou-ga-ii v1 requires attr.past.aff.active; n1-wo-v1 produces pred.past.aff.plain -> none
    v_hou = by_id["v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite"]
    assert v_hou.slots[0].grammar_candidates == []

    # n1-wa-adj1 adj1 matches v-hou-ga-ii with identical bundle_id
    wa_adj_polite = by_id["n1-wa-adj1#n1=bare|adj1=pred.nonpast.aff.polite"]
    adj1_cands = set(wa_adj_polite.slots[2].grammar_candidates or [])
    assert "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite" in adj1_cands
    assert "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.plain" not in adj1_cands


def test_populate_excluded_distractors_detects_particle_siblings() -> None:
    spec = load_spec(REPO_ROOT / "spec")
    templates = _load_templates()
    forms = expand_templates(templates, [], spec)
    forms_with_siblings = populate_excluded_distractors(forms)
    by_id = {f.id: f for f in forms_with_siblings}

    wa_n2 = by_id["n1-wa-n2#n1=bare|n2=bare"]
    assert wa_n2.slots[1].excluded_distractors == ["が", "の", "も"]

    wa_adj = by_id["n1-wa-adj1#n1=bare|adj1=pred.nonpast.aff.plain"]
    assert wa_adj.slots[1].excluded_distractors == ["が"]

    ga_adj = by_id["n1-ga-adj1#n1=bare|adj1=pred.nonpast.aff.plain"]
    assert ga_adj.slots[1].excluded_distractors == ["は"]

    wo_v1 = by_id["n1-wo-v1#n1=bare|v1=pred.nonpast.aff.plain.active"]
    assert wo_v1.slots[1].excluded_distractors == []
