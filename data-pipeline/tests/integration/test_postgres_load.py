import json
import os
from pathlib import Path
from urllib.parse import quote, urlsplit, urlunsplit

import psycopg
import pytest

from luckybenkyou_pipeline.load.postgres import (
    compute_diff_markdown,
    load_to_staging,
    promote_version,
    prune_retired_versions,
)
from luckybenkyou_pipeline.process.build import build_dataset
from luckybenkyou_pipeline.process.noun_semantic_overrides import (
    SplitOverride,
    SplitSense,
    overrides_from_models,
)
from luckybenkyou_pipeline.process.noun_semantics import FixtureLookup
from luckybenkyou_pipeline.process.verb_collocations import FixtureVerbLookup
from luckybenkyou_pipeline.spec import load_spec

REPO_ROOT = Path(__file__).resolve().parents[3]
PIPELINE_ROOT = Path(__file__).resolve().parents[2]
FIXTURE_PATH = PIPELINE_ROOT / "tests/fixtures/openjlpt-n5-sample.json"
DEFAULT_DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"


def _with_credentials(db_url: str, username: str, password: str) -> str:
    parts = urlsplit(db_url)
    host = parts.hostname or "127.0.0.1"
    port = f":{parts.port}" if parts.port is not None else ""
    netloc = f"{quote(username, safe='')}:{quote(password, safe='')}@{host}{port}"
    return urlunsplit((parts.scheme, netloc, parts.path, parts.query, parts.fragment))


@pytest.mark.integration
def test_postgres_staging_load_diff_promote_and_backend_reader() -> None:
    db_url = os.environ.get("PIPELINE_DB_URL", DEFAULT_DB_URL)
    spec = load_spec(REPO_ROOT / "spec")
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
        templates_dir=PIPELINE_ROOT / "tests/fixtures/templates-semantic",
        spec=spec,
        levels=["N5"],
        openjlpt_ref="integration-fixture-v1",
        tagger=FixtureLookup({"家": ["place"], "青": ["abstract"], "先生": ["person"]}),
        overrides=overrides,
    )

    test_version = "it-test-v1"
    with psycopg.connect(db_url) as conn, conn.transaction():
        prior_live = conn.execute(
            "SELECT id FROM content.dataset_versions WHERE status = 'live'"
        ).fetchone()
        prior_live_id = prior_live[0] if prior_live else None
        conn.execute(
            """
            DO $$
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'it_pipeline_writer') THEN
                    CREATE ROLE it_pipeline_writer
                        WITH LOGIN PASSWORD 'it_pipeline_pw' NOSUPERUSER NOBYPASSRLS;
                END IF;
            END
            $$;
            """
        )
        conn.execute("GRANT pipeline_writer TO it_pipeline_writer;")

    pipeline_url = _with_credentials(db_url, "it_pipeline_writer", "it_pipeline_pw")

    try:
        loaded_id = load_to_staging(pipeline_url, artifact, version_id=test_version)
        assert loaded_id == test_version

        with psycopg.connect(db_url) as conn:
            row = conn.execute(
                "SELECT status, openjlpt_ref, summary FROM content.dataset_versions WHERE id = %s",
                (test_version,),
            ).fetchone()
            assert row is not None
            assert (row[0], row[1]) == ("staging", "integration-fixture-v1")
            assert row[2]["semantic"]["source"] == "fixture"
            assert row[2]["semantic"]["noun_overrides_sha256"] == overrides.sha256
            assert row[2]["semantic"]["report"]["split_nouns"] == 1

            vocab_count = conn.execute(
                "SELECT count(*) FROM content.vocab WHERE dataset_version = %s",
                (test_version,),
            ).fetchone()
            assert vocab_count is not None and vocab_count[0] == len(artifact.vocab)

            form_count = conn.execute(
                "SELECT count(*) FROM content.grammar_forms WHERE dataset_version = %s",
                (test_version,),
            ).fetchone()
            assert form_count is not None and form_count[0] == len(artifact.filled.forms)

            slot_count = conn.execute(
                "SELECT count(*) FROM content.grammar_slots WHERE dataset_version = %s",
                (test_version,),
            ).fetchone()
            expected_slots = sum(len(f.slots) for f in artifact.filled.forms)
            assert slot_count is not None and slot_count[0] == expected_slots

        diff_md = compute_diff_markdown(pipeline_url, staging_version_id=test_version)
        assert test_version in diff_md
        assert "Dataset Version Diff" in diff_md

        promote_version(pipeline_url, test_version)
        pruned = prune_retired_versions(pipeline_url, keep=3)
        assert pruned >= 0

        with psycopg.connect(db_url) as conn, conn.transaction():
            conn.execute("SET LOCAL ROLE backend_reader")
            live_row = conn.execute(
                "SELECT id, status FROM content.dataset_versions WHERE status = 'live'"
            ).fetchone()
            assert live_row == (test_version, "live")
            reader_forms = conn.execute(
                "SELECT count(*) FROM content.grammar_forms WHERE dataset_version = %s",
                (test_version,),
            ).fetchone()
            assert reader_forms is not None and reader_forms[0] == len(artifact.filled.forms)

            reader_vp = conn.execute(
                "SELECT count(*) FROM content.vocab_candidate_pools "
                "WHERE dataset_version = %s",
                (test_version,),
            ).fetchone()
            assert reader_vp is not None and reader_vp[0] == len(
                artifact.filled.vocab_pools or {}
            )

            reader_vpm = conn.execute(
                "SELECT count(*) FROM content.vocab_pool_members "
                "WHERE dataset_version = %s",
                (test_version,),
            ).fetchone()
            expected_vpm = sum(
                len(vp.vocab_ids) for vp in (artifact.filled.vocab_pools or {}).values()
            )
            assert reader_vpm is not None and reader_vpm[0] == expected_vpm

            reader_gp = conn.execute(
                "SELECT count(*) FROM content.grammar_candidate_pools "
                "WHERE dataset_version = %s",
                (test_version,),
            ).fetchone()
            assert reader_gp is not None and reader_gp[0] == len(
                artifact.filled.grammar_pools or {}
            )

            reader_gpm = conn.execute(
                "SELECT count(*) FROM content.grammar_pool_members "
                "WHERE dataset_version = %s",
                (test_version,),
            ).fetchone()
            expected_gpm = sum(
                len(gp.form_ids) for gp in (artifact.filled.grammar_pools or {}).values()
            )
            assert reader_gpm is not None and reader_gpm[0] == expected_gpm

            linked_slots = conn.execute(
                "SELECT count(*) FROM content.grammar_slots "
                "WHERE dataset_version = %s AND grammar_pool_id IS NOT NULL",
                (test_version,),
            ).fetchone()
            assert linked_slots is not None and linked_slots[0] > 0

            tagged_row = conn.execute(
                "SELECT semantic_tags FROM content.vocab "
                "WHERE dataset_version = %s AND word = '先生'",
                (test_version,),
            ).fetchone()
            assert tagged_row == (["animate", "person"],)

            split_rows = conn.execute(
                "SELECT id, semantic_tags FROM content.vocab "
                "WHERE dataset_version = %s AND word = '魚' ORDER BY id",
                (test_version,),
            ).fetchall()
            assert split_rows == [
                ("fish000001:noun#animal", ["animate"]),
                ("fish000001:noun#food", ["food", "inanimate"]),
            ]
    finally:
        with psycopg.connect(db_url) as conn, conn.transaction():
            conn.execute(
                "UPDATE content.dataset_versions SET status = 'retired' WHERE id = %s",
                (test_version,),
            )
            if prior_live_id is not None:
                conn.execute(
                    "UPDATE content.dataset_versions SET status = 'live' WHERE id = %s",
                    (prior_live_id,),
                )
            conn.execute(
                "DELETE FROM content.dataset_versions WHERE id = %s",
                (test_version,),
            )
            conn.execute("DROP ROLE IF EXISTS it_pipeline_writer")


@pytest.mark.integration
def test_postgres_load_collocation_pools_and_reader(tmp_path: Path) -> None:
    db_url = os.environ.get("PIPELINE_DB_URL", DEFAULT_DB_URL)
    spec = load_spec(REPO_ROOT / "spec")
    templates_dir = tmp_path / "templates"
    n5_dir = templates_dir / "n5"
    n5_dir.mkdir(parents=True)
    (n5_dir / "colloc.json").write_text(
        json.dumps(
            [
                {
                    "id": "it-noun-wo-verb",
                    "written": "NをV",
                    "jlpt_level": "N5",
                    "topics": ["collocation"],
                    "description": "Integration collocation test template",
                    "slots": [
                        {
                            "id": "obj",
                            "role": "Noun",
                            "valid_subtypes": ["n"],
                            "collocates_with": {"slot": "verb", "arg": "object"},
                            "allow_nesting": False,
                            "form": "bare",
                        },
                        {"id": "p", "role": "Particle", "surface": "を"},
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
        {
            "id": "it-pan",
            "jmdict_id": 2000001,
            "word": "パン",
            "reading": "パン",
            "romaji": "pan",
            "meanings": ["bread"],
            "pos": ["n"],
            "level": "N5",
        },
        {
            "id": "it-taberu",
            "jmdict_id": 1358280,
            "word": "食べる",
            "reading": "たべる",
            "romaji": "taberu",
            "meanings": ["to eat"],
            "pos": ["v1", "vt"],
            "level": "N5",
        },
    ]
    artifact = build_dataset(
        raw_vocab_entries=raw_vocab,
        templates_dir=templates_dir,
        spec=spec,
        levels=["N5"],
        openjlpt_ref="integration-colloc-v1",
        tagger=FixtureLookup({"パン": ["food", "inanimate"]}),
        verb_lookup=FixtureVerbLookup({"食べる": {"object": ["food"]}}),
    )

    test_version = "it-colloc-v1"
    with psycopg.connect(db_url) as conn, conn.transaction():
        prior_live = conn.execute(
            "SELECT id FROM content.dataset_versions WHERE status = 'live'"
        ).fetchone()
        prior_live_id = prior_live[0] if prior_live else None
        conn.execute(
            """
            DO $$
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'it_pipeline_writer') THEN
                    CREATE ROLE it_pipeline_writer
                        WITH LOGIN PASSWORD 'it_pipeline_pw' NOSUPERUSER NOBYPASSRLS;
                END IF;
            END
            $$;
            """
        )
        conn.execute("GRANT pipeline_writer TO it_pipeline_writer;")

    pipeline_url = _with_credentials(db_url, "it_pipeline_writer", "it_pipeline_pw")
    try:
        loaded_id = load_to_staging(pipeline_url, artifact, version_id=test_version)
        assert loaded_id == test_version

        diff_md = compute_diff_markdown(pipeline_url, staging_version_id=test_version)
        assert "slot_collocation_pools" in diff_md

        promote_version(pipeline_url, test_version)

        with psycopg.connect(db_url) as conn, conn.transaction():
            conn.execute("SET LOCAL ROLE backend_reader")
            slot_row = conn.execute(
                "SELECT collocates_with_slot, vocab_pool_id, grammar_pool_id "
                "FROM content.grammar_slots "
                "WHERE dataset_version = %s AND slot_id = 'obj'",
                (test_version,),
            ).fetchone()
            assert slot_row == ("verb", None, None)

            pool_rows = conn.execute(
                "SELECT slot_id, driver_vocab_id, vocab_pool_id, grammar_pool_id "
                "FROM content.slot_collocation_pools WHERE dataset_version = %s",
                (test_version,),
            ).fetchall()
            assert len(pool_rows) == 1
            assert pool_rows[0][0] == "obj"
            assert pool_rows[0][1] == "it-taberu:verb"
            assert pool_rows[0][2] is not None
    finally:
        with psycopg.connect(db_url) as conn, conn.transaction():
            conn.execute(
                "UPDATE content.dataset_versions SET status = 'retired' WHERE id = %s",
                (test_version,),
            )
            if prior_live_id is not None:
                conn.execute(
                    "UPDATE content.dataset_versions SET status = 'live' WHERE id = %s",
                    (prior_live_id,),
                )
            conn.execute(
                "DELETE FROM content.dataset_versions WHERE id = %s",
                (test_version,),
            )
            conn.execute("DROP ROLE IF EXISTS it_pipeline_writer")
