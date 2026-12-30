from __future__ import annotations

from pathlib import Path

import pytest

from luckybenkyou_pipeline.models.template import GrammarTemplate
from luckybenkyou_pipeline.models.vocab import VerbRecord
from luckybenkyou_pipeline.process.verb_collocation_overrides import (
    VerbAddOverride,
    VerbSetOverride,
    VerbSplitOverride,
    VerbSplitSense,
    verb_overrides_from_models,
)
from luckybenkyou_pipeline.process.verb_collocations import (
    FixtureVerbLookup,
    resolve_verb_collocations,
)
from luckybenkyou_pipeline.spec import load_spec
from luckybenkyou_pipeline.validate.validator import (
    ValidationIssueError,
    lint_fixed_verb_collocations,
    validate_filled_output,
    validate_templates_data,
)

PIPELINE_ROOT = Path(__file__).resolve().parents[2]
SPEC_ROOT = PIPELINE_ROOT.parent / "spec"


def _make_verb(vid: str, word: str, reading: str, conj_class: str = "v1") -> VerbRecord:
    return VerbRecord(
        id=vid,
        openjlpt_id=vid,
        jmdict_id=1000001,
        word=word,
        reading=reading,
        romaji=reading,
        meanings=[word],
        jlpt_level="N5",
        conj_class=conj_class,
        is_transitive=True,
        is_intransitive=False,
    )


def _base_template(
    *,
    colloc: dict[str, str] | None = None,
    verb_nesting: bool = False,
) -> dict[str, object]:
    noun_slot: dict[str, object] = {
        "id": "n",
        "role": "Noun",
        "valid_subtypes": ["n"],
        "form": "bare",
    }
    if colloc is not None:
        noun_slot["collocates_with"] = colloc
    return {
        "id": "tmpl-test",
        "written": "NをV",
        "jlpt_level": "N5",
        "topics": ["test"],
        "description": "Test template",
        "slots": [
            noun_slot,
            {"id": "p", "role": "Particle", "surface": "を"},
            {
                "id": "v",
                "role": "Verb",
                "transitivity": "vt",
                "allow_nesting": verb_nesting,
                "form": "nonpast",
            },
        ],
        "result": {"follows": "v"},
    }


def test_template_collocates_with_two_pass_validation() -> None:
    spec = load_spec(SPEC_ROOT)

    with pytest.raises(ValidationIssueError, match="does not exist"):
        validate_templates_data(
            [_base_template(colloc={"slot": "missing_v", "arg": "object"})],
            spec,
        )

    with pytest.raises(ValidationIssueError, match="self-collocate"):
        validate_templates_data(
            [_base_template(colloc={"slot": "n", "arg": "object"})],
            spec,
        )

    with pytest.raises(ValidationIssueError, match="VerbSlot"):
        validate_templates_data(
            [_base_template(colloc={"slot": "p", "arg": "object"})],
            spec,
        )

    with pytest.raises(ValidationIssueError, match="allow_nesting"):
        validate_templates_data(
            [_base_template(colloc={"slot": "v", "arg": "object"}, verb_nesting=True)],
            spec,
        )


def test_filled_output_collocations_exact_driver_keys_and_refs(tmp_path: Path) -> None:
    import json

    spec = load_spec(SPEC_ROOT)
    sample = json.loads(
        (SPEC_ROOT / "examples/collocation-filled-sample.json").read_text(encoding="utf-8")
    )
    validate_filled_output(sample, spec)

    broken = json.loads(json.dumps(sample))
    colloc_slot = next(
        s for f in broken["forms"] for s in f["slots"] if "collocations" in s
    )
    colloc_slot["collocations"]["by_vocab_id"].pop(
        next(iter(colloc_slot["collocations"]["by_vocab_id"]))
    )
    with pytest.raises(ValidationIssueError, match="by_vocab_id"):
        validate_filled_output(broken, spec)


def _fixed_verb_template(
    noun_tags: list[str],
    particle: str,
    verb_lexeme: str | dict[str, str],
    verb_form: str = "nonpast",
) -> GrammarTemplate:
    return GrammarTemplate.model_validate(
        {
            "id": "lint-test",
            "written": "N+P+V",
            "jlpt_level": "N5",
            "topics": ["test"],
            "description": "Fixed verb linter test",
            "slots": [
                {
                    "id": "n",
                    "role": "Noun",
                    "valid_subtypes": ["n"],
                    "semantic_tags": noun_tags,
                    "form": "bare",
                },
                {"id": "p", "role": "Particle", "surface": particle},
                {
                    "id": "v",
                    "role": "Fixed",
                    "lexeme": verb_lexeme,
                    "form": verb_form,
                },
            ],
            "result": {"follows": "v"},
        }
    )


def test_fixed_verb_linter_catches_mismatches_and_skips_ambiguous_particles() -> None:
    spec = load_spec(SPEC_ROOT)
    verbs = [
        _make_verb("v-eat", "食べる", "たべる", "v1"),
        _make_verb("v-go", "行く", "いく", "v5k-s"),
        _make_verb("v-kakeru", "かける", "かける", "v1"),
    ]
    overrides = verb_overrides_from_models(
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
    lookup = FixtureVerbLookup(
        {
            "食べる": {"object": ["food"], "subject": ["animate"]},
            "行く": {"destination": ["place"], "location": ["place"], "transport": ["vehicle"]},
        }
    )
    updated_vocab, table, _ = resolve_verb_collocations(verbs, lookup, overrides, spec)

    # Mismatch: person + を + 食べる (food)
    with pytest.raises(ValidationIssueError, match="食べる"):
        lint_fixed_verb_collocations(
            templates=[_fixed_verb_template(["person"], "を", "食べる:v1")],
            spec=spec,
            collocation_table=table,
            vocab=updated_vocab,
        )

    # Valid: food + を + 食べる
    lint_fixed_verb_collocations(
        templates=[_fixed_verb_template(["food"], "を", "食べる:v1")],
        spec=spec,
        collocation_table=table,
        vocab=updated_vocab,
    )

    # Skipped ambiguous particles: は, temporal に, instrument で
    lint_fixed_verb_collocations(
        templates=[
            _fixed_verb_template(["person"], "は", "食べる:v1"),
            _fixed_verb_template(["time"], "に", "行く:v5k-s"),
            _fixed_verb_template(["object"], "で", "食べる:v1"),
        ],
        spec=spec,
        collocation_table=table,
        vocab=updated_vocab,
    )

    # Split verb union: eyewear + を + かける passes because glasses sense has object=eyewear
    lint_fixed_verb_collocations(
        templates=[_fixed_verb_template(["eyewear"], "を", "かける:v1")],
        spec=spec,
        collocation_table=table,
        vocab=updated_vocab,
    )


def test_fixed_verb_linter_offline_override_only_fallback() -> None:
    spec = load_spec(SPEC_ROOT)
    overrides = verb_overrides_from_models(
        [
            VerbSetOverride(
                word="食べる",
                reading="たべる",
                op="set",
                collocations={"object": ["food"]},
            ),
            VerbAddOverride(
                word="飲む",
                reading="のむ",
                op="add",
                collocations={"object": ["drink"]},
            ),
        ],
        spec,
    )

    # SetOverride applies offline without data/wn
    with pytest.raises(ValidationIssueError, match="食べる"):
        lint_fixed_verb_collocations(
            templates=[_fixed_verb_template(["person"], "を", "食べる:v1")],
            spec=spec,
            verb_overrides=overrides,
        )

    # AddOverride (depends on WN-JA base) is skipped cleanly in override-only mode
    lint_fixed_verb_collocations(
        templates=[_fixed_verb_template(["person"], "を", "飲む:v5m")],
        spec=spec,
        verb_overrides=overrides,
    )
