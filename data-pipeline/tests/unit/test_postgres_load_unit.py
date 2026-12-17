import inspect
from typing import Any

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
