import json
import re
from pathlib import Path

import pytest
from typer.testing import CliRunner

import luckybenkyou_pipeline.cli as cli_module
from luckybenkyou_pipeline.cli import app
from luckybenkyou_pipeline.load.postgres import VersionSnapshot, format_diff_markdown

REPO_ROOT = Path(__file__).resolve().parents[3]
PIPELINE_ROOT = Path(__file__).resolve().parents[2]
FIXTURE_PATH = PIPELINE_ROOT / "tests/fixtures/openjlpt-n5-sample.json"


def test_format_diff_markdown_renders_counts_and_deltas() -> None:
    live = VersionSnapshot(
        version_id="seed-v1",
        status="live",
        openjlpt_ref="openjlpt-n5-seed",
        templates_hash="seed-t",
        spec_hash="1.0.0",
        counts={
            "vocab": 10,
            "grammar_templates": 2,
            "grammar_forms": 2,
            "vocab_candidate_pools": 3,
            "vocab_pool_members": 10,
            "grammar_candidate_pools": 2,
            "grammar_pool_members": 2,
            "grammar_slots": 7,
        },
        vocab_ids={"ebec658463:noun", "old:noun"},
        template_ids={"n1-no-n2", "v-hou-ga-ii"},
        form_ids={"n1-no-n2#n1=bare|n2=bare"},
        vocab_pool_ids={"noun[n]", "noun[n|pn]", "verb[any]"},
        grammar_pool_ids={"noun[n]@bare@N5", "noun[n|pn]@bare@N5"},
    )
    staging = VersionSnapshot(
        version_id="build-test",
        status="staging",
        openjlpt_ref="sha-new",
        templates_hash="new-t",
        spec_hash="spec-new",
        counts={
            "vocab": 28,
            "grammar_templates": 8,
            "grammar_forms": 26,
            "vocab_candidate_pools": 5,
            "vocab_pool_members": 31,
            "grammar_candidate_pools": 4,
            "grammar_pool_members": 22,
            "grammar_slots": 82,
        },
        vocab_ids={"ebec658463:noun", "new:verb"},
        template_ids={"n1-no-n2", "v-hou-ga-ii", "n1-wa-n2"},
        form_ids={"n1-no-n2#n1=bare|n2=bare", "n1-wa-n2#n1=bare|n2=bare"},
        vocab_pool_ids={"noun[n]", "noun[n|pn]", "verb[any]", "verb[vt]"},
        grammar_pool_ids={"noun[n]@bare@N5", "noun[n|pn]@bare@N5"},
    )
    md = format_diff_markdown(staging=staging, live=live)
    assert "build-test" in md
    assert "seed-v1" in md
    assert "+18" in md
    assert "n1-wa-n2" in md
    assert "new:verb" in md
    assert "old:noun" in md


def test_cli_build_and_validate_offline_with_fixture(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from luckybenkyou_pipeline.process.noun_semantics import FixtureLookup
    from luckybenkyou_pipeline.process.verb_collocations import FixtureVerbLookup

    raw_dir = tmp_path / "data" / "raw"
    raw_dir.mkdir(parents=True)
    raw_dir.joinpath("n5.json").write_text(
        FIXTURE_PATH.read_text(encoding="utf-8"),
        encoding="utf-8",
    )
    raw_dir.joinpath("metadata.json").write_text(
        json.dumps({"openjlpt_ref": "fixture-sha", "levels": ["N5"]}),
        encoding="utf-8",
    )

    monkeypatch.setattr(
        cli_module,
        "_build_default_tagger",
        lambda data_dir, spec: FixtureLookup(
            {"家": ["place"], "先生": ["person"], "青": ["object"]}
        ),
    )
    monkeypatch.setattr(
        cli_module,
        "_build_default_verb_lookup",
        lambda data_dir, spec: FixtureVerbLookup({}),
    )

    runner = CliRunner()
    build_res = runner.invoke(
        app,
        [
            "build",
            "--levels",
            "N5",
            "--templates-dir",
            str(PIPELINE_ROOT / "tests/fixtures/templates-semantic"),
            "--data-dir",
            str(tmp_path / "data"),
            "--spec-dir",
            str(REPO_ROOT / "spec"),
        ],
    )
    assert build_res.exit_code == 0, build_res.output
    assert (tmp_path / "data/vocab.json").is_file()
    assert (tmp_path / "data/filled_grammar.json").is_file()
    assert (tmp_path / "data/manifest.json").is_file()

    val_res = runner.invoke(
        app,
        [
            "validate",
            "--templates-dir",
            str(PIPELINE_ROOT / "tests/fixtures/templates-semantic"),
            "--data-dir",
            str(tmp_path / "data"),
            "--spec-dir",
            str(REPO_ROOT / "spec"),
        ],
    )
    assert val_res.exit_code == 0, val_res.output


def test_cli_all_promote_without_db_url_fails_fast(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("PIPELINE_DB_URL", raising=False)

    def fail_if_called(*args: object, **kwargs: object) -> object:
        raise AssertionError("fetch_openjlpt / build_dataset must not run when --promote lacks db")

    monkeypatch.setattr(cli_module, "fetch_openjlpt", fail_if_called)
    monkeypatch.setattr(cli_module, "build_dataset", fail_if_called)

    runner = CliRunner()
    res = runner.invoke(app, ["all", "--promote"])
    plain_output = re.sub(r"\x1b\[[0-9;]*m", "", res.output)
    assert res.exit_code != 0
    assert "--promote requires --db-url or PIPELINE_DB_URL" in plain_output


def test_cli_build_without_wordnet_fails_and_tagger_roundtrips_provenance(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from luckybenkyou_pipeline.process.noun_semantics import FixtureLookup
    from luckybenkyou_pipeline.process.verb_collocations import FixtureVerbLookup

    raw_dir = tmp_path / "data" / "raw"
    raw_dir.mkdir(parents=True)
    raw_dir.joinpath("n5.json").write_text(
        FIXTURE_PATH.read_text(encoding="utf-8"),
        encoding="utf-8",
    )
    raw_dir.joinpath("metadata.json").write_text(
        json.dumps({"openjlpt_ref": "fixture-sha", "levels": ["N5"]}),
        encoding="utf-8",
    )

    runner = CliRunner()
    fail_res = runner.invoke(
        app,
        [
            "build",
            "--levels",
            "N5",
            "--templates-dir",
            str(PIPELINE_ROOT / "tests/fixtures/templates-semantic"),
            "--data-dir",
            str(tmp_path / "data"),
            "--spec-dir",
            str(REPO_ROOT / "spec"),
        ],
    )
    assert fail_res.exit_code != 0
    assert "run `pipeline fetch` first" in re.sub(r"\x1b\[[0-9;]*m", "", fail_res.output)

    monkeypatch.setattr(
        cli_module,
        "_build_default_tagger",
        lambda data_dir, spec: FixtureLookup({"青": ["inanimate"], "先生": ["person"]}),
    )
    monkeypatch.setattr(
        cli_module,
        "_build_default_verb_lookup",
        lambda data_dir, spec: FixtureVerbLookup({}),
    )
    overrides_path = tmp_path / "overrides.json"
    overrides_path.write_text(
        json.dumps(
            {
                "version": 1,
                "overrides": [
                    {"word": "家", "reading": "いえ", "op": "set", "tags": ["place"]},
                    {"word": "未登録", "reading": "みとうろく", "op": "set", "tags": ["object"]},
                ],
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    ok_res = runner.invoke(
        app,
        [
            "build",
            "--levels",
            "N5",
            "--templates-dir",
            str(PIPELINE_ROOT / "tests/fixtures/templates-semantic"),
            "--data-dir",
            str(tmp_path / "data"),
            "--spec-dir",
            str(REPO_ROOT / "spec"),
            "--noun-overrides-path",
            str(overrides_path),
        ],
    )
    assert ok_res.exit_code == 0, ok_res.output
    assert "WARNING: 1 unmatched semantic override(s)" in ok_res.output
    loaded = cli_module._load_artifact_from_disk(
        tmp_path / "data",
        PIPELINE_ROOT / "tests/fixtures/templates-semantic",
        REPO_ROOT / "spec",
    )
    assert loaded.semantic is not None
    assert loaded.semantic["source"] == "fixture"
    assert loaded.semantic["noun_override_count"] == 2
    assert len(loaded.semantic["noun_overrides_sha256"]) == 64
    assert loaded.semantic["report"]["tagged_nouns"] >= 1
    assert loaded.semantic["report"]["overridden_nouns"] == 1
    assert loaded.semantic["report"]["unmatched_overrides"] == 1

    bad_overrides = tmp_path / "bad_overrides.json"
    bad_overrides.write_text(
        json.dumps(
            {
                "version": 1,
                "overrides": [{"word": "パン", "reading": "パン", "op": "set", "tags": ["food"]}],
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    bad_val = runner.invoke(
        app,
        [
            "validate",
            "--templates-dir",
            str(PIPELINE_ROOT / "tests/fixtures/templates-semantic"),
            "--data-dir",
            str(tmp_path / "data"),
            "--spec-dir",
            str(REPO_ROOT / "spec"),
            "--noun-overrides-path",
            str(bad_overrides),
        ],
    )
    assert bad_val.exit_code != 0
