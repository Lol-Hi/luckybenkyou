"""Fetch vocabulary JSON and commit metadata from OpenJLPT."""

from __future__ import annotations

import json
from collections.abc import Sequence
from contextlib import nullcontext
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

import httpx

DEFAULT_REF = "main"
COMMIT_RESOLVE_TIMEOUT_SECONDS = 15.0
FETCH_TIMEOUT_SECONDS = 30.0
JSDELIVR_URL_TEMPLATE = "https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@{ref}/data/json/vocab/{level}.json"
GITHUB_COMMIT_URL_TEMPLATE = "https://api.github.com/repos/evanclan/OpenJLPT/commits/{ref}"


@dataclass(frozen=True)
class FetchResult:
    """Result metadata from fetching OpenJLPT datasets.

    Attributes:
        openjlpt_ref: Resolved commit SHA or ETag-tagged ref string.
        levels: Normalized uppercase JLPT levels fetched.
        raw_files: Mapping from JLPT level to written raw JSON path.
        metadata_path: Path to the written ``metadata.json`` file.
    """

    openjlpt_ref: str
    levels: list[str]
    raw_files: dict[str, Path]
    metadata_path: Path


def _resolve_commit_ref(client: httpx.Client, ref: str) -> str | None:
    """Resolve an OpenJLPT git ref to a commit SHA via GitHub, or return None."""
    try:
        resp = client.get(
            GITHUB_COMMIT_URL_TEMPLATE.format(ref=ref),
            headers={"Accept": "application/vnd.github+json"},
            timeout=COMMIT_RESOLVE_TIMEOUT_SECONDS,
        )
    except httpx.HTTPError:
        return None
    if resp.status_code != 200:
        return None
    sha = resp.json().get("sha")
    return sha if isinstance(sha, str) and sha else None


def fetch_openjlpt(
    levels: Sequence[str],
    data_dir: Path,
    ref: str = DEFAULT_REF,
    client: httpx.Client | None = None,
) -> FetchResult:
    """Fetch OpenJLPT JSON files for the given JLPT levels and write UTF-8 files + metadata.

    Args:
        levels: JLPT level codes to download (for example, ``["N5", "N4"]``).
        data_dir: Pipeline data directory where ``raw/`` outputs are written.
        ref: Git branch, tag, or commit SHA in ``evanclan/OpenJLPT``.
        client: Optional pre-configured ``httpx.Client`` for testing or reuse.

    Returns:
        Metadata describing the resolved ref and written raw files.

    Raises:
        ValueError: If ``levels`` contains no non-empty level codes.
        httpx.HTTPError: If downloading a level JSON file fails.
    """
    normalized_levels = [lvl.strip().upper() for lvl in levels if lvl.strip()]
    if not normalized_levels:
        raise ValueError("At least one JLPT level must be specified")

    raw_dir = data_dir / "raw"
    raw_dir.mkdir(parents=True, exist_ok=True)

    with (
        nullcontext(client)
        if client is not None
        else httpx.Client(timeout=FETCH_TIMEOUT_SECONDS)
    ) as http:
        commit_sha = _resolve_commit_ref(http, ref)
        raw_files: dict[str, Path] = {}
        etags: list[str] = []

        for level in normalized_levels:
            url = JSDELIVR_URL_TEMPLATE.format(ref=ref, level=level.lower())
            resp = http.get(url)
            resp.raise_for_status()
            payload = resp.json()
            etag = resp.headers.get("etag", "").strip('"')
            if etag:
                etags.append(etag)

            out_path = raw_dir / f"{level.lower()}.json"
            out_path.write_text(
                json.dumps(payload, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
            raw_files[level] = out_path

        resolved_ref = commit_sha or (f"{ref}:{etags[0]}" if etags else ref)
        metadata = {
            "openjlpt_ref": resolved_ref,
            "requested_ref": ref,
            "levels": normalized_levels,
            "fetched_at": datetime.now(UTC).isoformat(),
        }
        metadata_path = raw_dir / "metadata.json"
        metadata_path.write_text(
            json.dumps(metadata, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        return FetchResult(
            openjlpt_ref=resolved_ref,
            levels=normalized_levels,
            raw_files=raw_files,
            metadata_path=metadata_path,
        )
