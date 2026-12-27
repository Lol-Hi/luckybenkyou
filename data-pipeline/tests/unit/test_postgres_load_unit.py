import inspect
from typing import Any

import pytest
from typer.testing import CliRunner

from luckybenkyou_pipeline import cli
from luckybenkyou_pipeline.load import postgres


class _RecordingCursor:
    def __init__(self) -> None:
        self.calls: list[tuple[str, list[tuple[Any, ...]]]] = []

    def executemany(self, statement: str, rows: list[tuple[Any, ...]]) -> None:
        self.calls.append((statement, list(rows)))


def test_insert_rows_skips_empty_and_pipelines_non_empty() -> None:
    cur = _RecordingCursor()
    postgres._insert_rows(cur, "INSERT INTO content.vocab VALUES (%s)", [])  # type: ignore[arg-type]
    assert cur.calls == []

    rows = [("v1", "id1"), ("v1", "id2")]
    postgres._insert_rows(cur, "INSERT INTO content.vocab VALUES (%s, %s)", rows)  # type: ignore[arg-type]
    assert cur.calls == [("INSERT INTO content.vocab VALUES (%s, %s)", rows)]


def test_postgres_loader_avoids_copy_from_stdin_for_rls() -> None:
    source = inspect.getsource(postgres)
    assert "COPY content." not in source


def test_prune_retired_versions_rejects_negative_keep() -> None:
    with pytest.raises(ValueError, match="keep must be >= 0"):
        postgres.prune_retired_versions("postgresql://example/db", keep=-1)


def test_cli_prune_invokes_prune_retired_versions(monkeypatch: pytest.MonkeyPatch) -> None:
    recorded: list[tuple[str, int]] = []

    def fake_prune(db_url: str, keep: int = 3) -> int:
        recorded.append((db_url, keep))
        return 2

    monkeypatch.setattr(cli, "prune_retired_versions", fake_prune)
    runner = CliRunner()
    result = runner.invoke(cli.app, ["prune", "--keep", "3", "--db-url", "postgresql://test/db"])
    assert result.exit_code == 0, result.output
    assert recorded == [("postgresql://test/db", 3)]
    assert "Pruned 2 retired dataset version(s) (kept newest 3)" in result.output


def test_build_vocab_rows_and_staging_summary_include_semantic_metadata() -> None:
    from luckybenkyou_pipeline.models.filled import FilledGrammarOutput
    from luckybenkyou_pipeline.models.vocab import NounRecord, VerbRecord
    from luckybenkyou_pipeline.process.build import BuildArtifact

    noun = NounRecord(
        id="n1:noun",
        openjlpt_id="n1",
        jmdict_id=1,
        word="犬",
        reading="いぬ",
        romaji="inu",
        meanings=["dog"],
        conj_class="n",
        jlpt_level="N5",
        noun_subtypes=["n"],
        semantic_tags=["animate"],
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
    artifact = BuildArtifact(
        vocab=[noun, verb],
        filled=FilledGrammarOutput(
            spec_version="1.0.0",
            vocab_pools={},
            grammar_pools={},
            templates=[],
            forms=[],
        ),
        raw_templates={},
        openjlpt_ref="ref",
        templates_hash="th",
        spec_hash="sh",
        semantic={"source": "wn-ja", "report": {"tagged_nouns": 1}},
    )
    rows = postgres._build_vocab_rows("v1", artifact)
    assert rows[0][-1] == ["animate"]
    assert rows[1][-1] == []

    class _SummaryCur:
        def __init__(self) -> None:
            self.exec_calls: list[tuple[str, Any]] = []

        def execute(self, sql_text: str, params: Any = None) -> "_SummaryCur":
            self.exec_calls.append((sql_text, params))
            return self

        def fetchone(self) -> None:
            return None

    cur = _SummaryCur()
    postgres._replace_staging_version(cur, "v1", artifact)  # type: ignore[arg-type]
    insert_params = cur.exec_calls[-1][1]
    summary_jsonb = insert_params[-1]
    assert summary_jsonb.obj["semantic"]["source"] == "wn-ja"
