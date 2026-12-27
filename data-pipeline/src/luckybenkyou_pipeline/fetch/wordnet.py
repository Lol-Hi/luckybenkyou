"""Fetch and cache pinned Japanese and Open English WordNet lexicons offline."""

from __future__ import annotations

import importlib.metadata
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

import wn
from wn._config import config as wn_config

WN_JA_LEXICON = "omw-ja:1.4"
OEWN_LEXICON = "oewn:2025"
REQUIRED_LEXICONS: tuple[str, str] = (WN_JA_LEXICON, OEWN_LEXICON)


@dataclass(frozen=True)
class WordNetProvenance:
    """Pinned WordNet lexicon and package provenance metadata.

    Attributes:
        wn_ja_lexicon: Pinned Japanese WordNet specifier.
        oewn_lexicon: Pinned Open English Wordnet specifier used for hypernyms.
        wn_package_version: Installed ``wn`` Python package version.
        data_dir: Directory where ``wn.db`` and lexicon downloads are stored.
    """

    wn_ja_lexicon: str
    oewn_lexicon: str
    wn_package_version: str
    data_dir: Path


@contextmanager
def wn_data_dir(wn_dir: Path) -> Iterator[None]:
    """Temporarily scope ``wn_config.data_directory`` to ``wn_dir``.

    ``wn.Wordnet`` resolves ``wn_config.data_directory`` dynamically on every
    query rather than pinning a SQLite connection at ``__init__``. Reading the
    public ``wn_config.data_directory`` getter when unset also attempts to
    ``mkdir(~/.wn_data)``, so we snapshot ``_data_directory`` directly to keep
    offline/sandboxed runs isolated.

    Args:
        wn_dir: Target WordNet database directory.
    """
    previous = getattr(wn_config, "_data_directory", None)
    wn_config.data_directory = wn_dir
    try:
        yield
    finally:
        if previous is None:
            wn_config._data_directory = None  # type: ignore[attr-defined]
        else:
            wn_config.data_directory = previous


def installed_lexicon_specs(wn_dir: Path) -> set[str]:
    """Return installed ``<id>:<version>`` lexicon specifiers inside ``wn_dir``.

    Args:
        wn_dir: WordNet database directory.

    Returns:
        Set of installed lexicon specifiers (for example, ``{"omw-ja:1.4"}``).
    """
    with wn_data_dir(wn_dir):
        return {f"{lex.id}:{lex.version}" for lex in wn.lexicons()}


def ensure_wn_ja(data_dir: Path) -> WordNetProvenance:
    """Ensure pinned ``omw-ja`` and ``oewn`` lexicons are downloaded under ``data_dir/wn``.

    Args:
        data_dir: Pipeline data directory (``data/wn`` is created inside it).

    Returns:
        :class:`WordNetProvenance` describing the exact pinned lexicons.
    """
    wn_dir = data_dir / "wn"
    wn_dir.mkdir(parents=True, exist_ok=True)
    wn_pkg_version = importlib.metadata.version("wn")

    with wn_data_dir(wn_dir):
        try:
            installed = {f"{lex.id}:{lex.version}" for lex in wn.lexicons()}
        except wn.DatabaseError:
            # Rebuild cleanly if a cached wn.db was created by an older wn schema.
            db_path = wn_dir / "wn.db"
            if db_path.is_file():
                db_path.unlink()
            installed = set()

        for spec in REQUIRED_LEXICONS:
            if spec not in installed:
                wn.download(spec)

    return WordNetProvenance(
        wn_ja_lexicon=WN_JA_LEXICON,
        oewn_lexicon=OEWN_LEXICON,
        wn_package_version=wn_pkg_version,
        data_dir=wn_dir,
    )
