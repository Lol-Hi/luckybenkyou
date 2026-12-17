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
