import json
from pathlib import Path

import httpx

from luckybenkyou_pipeline.fetch.openjlpt import fetch_openjlpt


def test_fetch_openjlpt_writes_utf8_files_and_metadata(tmp_path: Path) -> None:
    sample_payload = [
        {
            "id": "ebec658463",
            "jmdict_id": 1381380,
            "word": "青",
            "reading": "あお",
            "romaji": "ao",
            "meanings": ["blue"],
            "pos": ["n"],
            "level": "N5",
        }
    ]

    def handler(request: httpx.Request) -> httpx.Response:
        if "api.github.com" in str(request.url):
            return httpx.Response(200, json={"sha": "abc123def456"})
        if str(request.url).endswith("/n5.json"):
            return httpx.Response(200, json=sample_payload)
        return httpx.Response(404)

    transport = httpx.MockTransport(handler)
    with httpx.Client(transport=transport) as client:
        out_dir = tmp_path / "nested" / "data"
        result = fetch_openjlpt(levels=["N5"], data_dir=out_dir, client=client)

    raw_file = out_dir / "raw" / "n5.json"
    meta_file = out_dir / "raw" / "metadata.json"
    assert raw_file.is_file()
    assert meta_file.is_file()
    loaded = json.loads(raw_file.read_text(encoding="utf-8"))
    assert loaded[0]["word"] == "青"
    assert result.openjlpt_ref == "abc123def456"
    meta = json.loads(meta_file.read_text(encoding="utf-8"))
    assert meta["openjlpt_ref"] == "abc123def456"
    assert meta["levels"] == ["N5"]


def test_fetch_openjlpt_falls_back_when_github_api_unavailable(tmp_path: Path) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if "api.github.com" in str(request.url):
            return httpx.Response(403, json={"message": "rate limit"})
        return httpx.Response(200, json=[], headers={"etag": '"etag-n5"'})

    transport = httpx.MockTransport(handler)
    with httpx.Client(transport=transport) as client:
        result = fetch_openjlpt(levels=["N5"], data_dir=tmp_path, ref="main", client=client)

    assert result.openjlpt_ref == "main:etag-n5"
