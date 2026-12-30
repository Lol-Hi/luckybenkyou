"""Load built datasets into Postgres content.* staging, compute diffs, and promote."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, LiteralString

import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb

from luckybenkyou_pipeline.models.vocab import NounRecord, VerbRecord
from luckybenkyou_pipeline.process.build import BuildArtifact

DIFF_ID_PREVIEW_LIMIT = 10

_INSERT_VOCAB_SQL: LiteralString = """
    INSERT INTO content.vocab (
        dataset_version, id, openjlpt_id, jmdict_id, word, reading, romaji,
        meanings, role, conj_class, jlpt_level, noun_subtypes,
        is_transitive, is_intransitive, semantic_tags
    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
"""

_INSERT_TEMPLATES_SQL: LiteralString = """
    INSERT INTO content.grammar_templates (
        dataset_version, id, written, jlpt_level, topics, description, source
    ) VALUES (%s, %s, %s, %s, %s, %s, %s)
"""

_INSERT_FORMS_SQL: LiteralString = """
    INSERT INTO content.grammar_forms (
        dataset_version, id, template_id, written,
        result_role, result_head_slot, result_features
    ) VALUES (%s, %s, %s, %s, %s, %s, %s)
"""

_INSERT_VOCAB_POOLS_SQL: LiteralString = """
    INSERT INTO content.vocab_candidate_pools (
        dataset_version, id, role, constraints
    ) VALUES (%s, %s, %s, %s)
"""

_INSERT_VOCAB_POOL_MEMBERS_SQL: LiteralString = """
    INSERT INTO content.vocab_pool_members (
        dataset_version, vocab_pool_id, vocab_id
    ) VALUES (%s, %s, %s)
"""

_INSERT_GRAMMAR_POOLS_SQL: LiteralString = """
    INSERT INTO content.grammar_candidate_pools (
        dataset_version, id, role, constraints, bundle_id, max_jlpt_level
    ) VALUES (%s, %s, %s, %s, %s, %s)
"""

_INSERT_GRAMMAR_POOL_MEMBERS_SQL: LiteralString = """
    INSERT INTO content.grammar_pool_members (
        dataset_version, grammar_pool_id, candidate_form_id
    ) VALUES (%s, %s, %s)
"""

_INSERT_SLOTS_SQL: LiteralString = """
    INSERT INTO content.grammar_slots (
        dataset_version, form_id, position, slot_id, role, surface, reading,
        lexeme_id, lexeme_inline, vocab_pool_id, grammar_pool_id,
        collocates_with_slot, alias, features, bundle_id, quiz_types,
        excluded_distractors
    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
"""

_INSERT_SLOT_COLLOCATION_POOLS_SQL: LiteralString = """
    INSERT INTO content.slot_collocation_pools (
        dataset_version, form_id, slot_id, driver_vocab_id,
        vocab_pool_id, grammar_pool_id
    ) VALUES (%s, %s, %s, %s, %s, %s)
"""

_CONTENT_TABLE_INSERTS: tuple[tuple[str, LiteralString], ...] = (
    ("vocab", _INSERT_VOCAB_SQL),
    ("grammar_templates", _INSERT_TEMPLATES_SQL),
    ("grammar_forms", _INSERT_FORMS_SQL),
    ("vocab_candidate_pools", _INSERT_VOCAB_POOLS_SQL),
    ("vocab_pool_members", _INSERT_VOCAB_POOL_MEMBERS_SQL),
    ("grammar_candidate_pools", _INSERT_GRAMMAR_POOLS_SQL),
    ("grammar_pool_members", _INSERT_GRAMMAR_POOL_MEMBERS_SQL),
    ("grammar_slots", _INSERT_SLOTS_SQL),
    ("slot_collocation_pools", _INSERT_SLOT_COLLOCATION_POOLS_SQL),
)

CONTENT_TABLES: tuple[str, ...] = tuple(table_name for table_name, _ in _CONTENT_TABLE_INSERTS)


@dataclass(frozen=True)
class _StagedRows:
    """Prepared row tuples grouped by content.* table name for bulk insertion."""

    rows_by_table: dict[str, list[tuple[Any, ...]]]


@dataclass(frozen=True)
class VersionSnapshot:
    """Summary counts and key IDs for one dataset_version row.

    Attributes:
        version_id: Dataset version identifier.
        status: Lifecycle status (``staging``, ``live``, or ``retired``).
        openjlpt_ref: OpenJLPT ref recorded for this version, if any.
        templates_hash: Deterministic hash of raw templates, if recorded.
        spec_hash: Combined SHA-256 hash of ``spec/`` files, if recorded.
        counts: Row counts per ``content.*`` table.
        vocab_ids: Set of ``vocab.id`` values in this version.
        template_ids: Set of ``grammar_templates.id`` values in this version.
        form_ids: Set of ``grammar_forms.id`` values in this version.
        vocab_pool_ids: Set of ``vocab_candidate_pools.id`` values in this version.
        grammar_pool_ids: Set of ``grammar_candidate_pools.id`` values in this version.
    """

    version_id: str
    status: str
    openjlpt_ref: str | None
    templates_hash: str | None
    spec_hash: str | None
    counts: dict[str, int]
    vocab_ids: set[str]
    template_ids: set[str]
    form_ids: set[str]
    vocab_pool_ids: set[str]
    grammar_pool_ids: set[str] = field(default_factory=set)


def default_version_id() -> str:
    """Generate a unique UTC timestamped dataset version identifier.

    Returns:
        Version identifier formatted as ``v-YYYYMMDD-HHMMSS``.
    """
    return f"v-{datetime.now(UTC).strftime('%Y%m%d-%H%M%S')}"


def _insert_rows(
    cur: psycopg.Cursor[Any],
    statement: LiteralString,
    rows: Sequence[tuple[Any, ...]],
) -> None:
    if not rows:
        return
    cur.executemany(statement, rows)


def _build_vocab_rows(target_version: str, artifact: BuildArtifact) -> list[tuple[Any, ...]]:
    """Build parameter tuples for inserting normalized vocab rows."""
    return [
        (
            target_version,
            v.id,
            v.openjlpt_id,
            v.jmdict_id,
            v.word,
            v.reading,
            v.romaji,
            v.meanings,
            v.role,
            v.conj_class,
            v.jlpt_level,
            list(v.noun_subtypes) if isinstance(v, NounRecord) else None,
            v.is_transitive if isinstance(v, VerbRecord) else None,
            v.is_intransitive if isinstance(v, VerbRecord) else None,
            list(v.semantic_tags) if isinstance(v, NounRecord) else [],
        )
        for v in artifact.vocab
    ]


def _build_slot_rows(
    target_version: str,
    artifact: BuildArtifact,
) -> list[tuple[Any, ...]]:
    """Build parameter tuples for grammar_slots."""
    slot_rows: list[tuple[Any, ...]] = []
    for form in artifact.filled.forms:
        for pos, slot in enumerate(form.slots):
            slot_rows.append(
                (
                    target_version,
                    form.id,
                    pos,
                    slot.id,
                    slot.role,
                    slot.surface,
                    slot.reading,
                    slot.lexeme_id,
                    Jsonb(slot.lexeme.model_dump()) if slot.lexeme is not None else None,
                    slot.vocab_pool_id,
                    slot.grammar_pool_id,
                    slot.collocations.driver_slot if slot.collocations is not None else None,
                    slot.alias,
                    Jsonb(slot.features.model_dump(exclude_none=True))
                    if slot.features is not None
                    else None,
                    slot.bundle_id,
                    list(slot.quiz),
                    list(slot.excluded_distractors)
                    if slot.excluded_distractors is not None
                    else None,
                )
            )
    return slot_rows


def _build_slot_collocation_pool_rows(
    target_version: str,
    artifact: BuildArtifact,
) -> list[tuple[Any, ...]]:
    """Build parameter tuples for slot_collocation_pools."""
    rows: list[tuple[Any, ...]] = []
    for form in artifact.filled.forms:
        for slot in form.slots:
            if slot.collocations is None:
                continue
            for driver_vocab_id, ref in sorted(slot.collocations.by_vocab_id.items()):
                rows.append(
                    (
                        target_version,
                        form.id,
                        slot.id,
                        driver_vocab_id,
                        ref.vocab_pool_id,
                        ref.grammar_pool_id,
                    )
                )
    return rows


def _prepare_staged_rows(target_version: str, artifact: BuildArtifact) -> _StagedRows:
    """Convert a BuildArtifact into table-keyed row tuples for staging."""
    template_rows = [
        (
            target_version,
            t.id,
            t.written,
            t.jlpt_level,
            list(t.topics),
            t.description,
            Jsonb(artifact.raw_templates[t.id]) if t.id in artifact.raw_templates else None,
        )
        for t in artifact.filled.templates
    ]
    form_rows = [
        (
            target_version,
            f.id,
            f.template_id,
            f.written,
            f.result.role,
            f.result.head,
            Jsonb(f.result.features.model_dump(exclude_none=True)),
        )
        for f in artifact.filled.forms
    ]
    vocab_pools = artifact.filled.vocab_pools
    vocab_pool_rows = [
        (target_version, vp.id, vp.role, Jsonb(vp.constraints))
        for vp in vocab_pools.values()
    ]
    vocab_pool_member_rows = [
        (target_version, vp.id, vid)
        for vp in vocab_pools.values()
        for vid in vp.vocab_ids
    ]
    grammar_pools = artifact.filled.grammar_pools
    grammar_pool_rows = [
        (target_version, gp.id, gp.role, Jsonb(gp.constraints), gp.bundle_id, gp.max_jlpt_level)
        for gp in grammar_pools.values()
    ]
    grammar_pool_member_rows = [
        (target_version, gp.id, fid)
        for gp in grammar_pools.values()
        for fid in gp.form_ids
    ]
    slot_rows = _build_slot_rows(target_version, artifact)
    slot_collocation_pool_rows = _build_slot_collocation_pool_rows(target_version, artifact)

    return _StagedRows(
        rows_by_table={
            "vocab": _build_vocab_rows(target_version, artifact),
            "grammar_templates": template_rows,
            "grammar_forms": form_rows,
            "vocab_candidate_pools": vocab_pool_rows,
            "vocab_pool_members": vocab_pool_member_rows,
            "grammar_candidate_pools": grammar_pool_rows,
            "grammar_pool_members": grammar_pool_member_rows,
            "grammar_slots": slot_rows,
            "slot_collocation_pools": slot_collocation_pool_rows,
        }
    )


def _replace_staging_version(
    cur: psycopg.Cursor[Any],
    target_version: str,
    artifact: BuildArtifact,
) -> None:
    """Replace an existing staging version row (failing if live/retired) and insert metadata."""
    existing = cur.execute(
        "SELECT status FROM content.dataset_versions WHERE id = %s FOR UPDATE",
        (target_version,),
    ).fetchone()
    if existing is not None:
        status = str(existing[0])
        if status != "staging":
            raise ValueError(
                f"Dataset version {target_version!r} already exists with status={status!r}"
            )
        cur.execute(
            "DELETE FROM content.dataset_versions WHERE id = %s",
            (target_version,),
        )

    summary = dict(artifact.manifest()["summary"])
    if artifact.semantic is not None:
        summary["semantic"] = artifact.semantic
    cur.execute(
        """
        INSERT INTO content.dataset_versions (
            id, status, openjlpt_ref, templates_hash, spec_hash, summary
        ) VALUES (%s, 'staging', %s, %s, %s, %s)
        """,
        (
            target_version,
            artifact.openjlpt_ref,
            artifact.templates_hash,
            artifact.spec_hash,
            Jsonb(summary),
        ),
    )


def _insert_staged_rows(cur: psycopg.Cursor[Any], staged: _StagedRows) -> None:
    for table_name, statement in _CONTENT_TABLE_INSERTS:
        _insert_rows(cur, statement, staged.rows_by_table[table_name])


def _verify_row_counts(
    cur: psycopg.Cursor[Any],
    target_version: str,
    staged: _StagedRows,
) -> None:
    """Verify inserted row counts match staged counts for every content.* table."""
    for table_name in CONTENT_TABLES:
        expected = len(staged.rows_by_table[table_name])
        query = sql.SQL("SELECT count(*) FROM content.{tbl} WHERE dataset_version = %s").format(
            tbl=sql.Identifier(table_name)
        )
        row = cur.execute(query, (target_version,)).fetchone()
        actual = int(row[0]) if row else 0
        if actual != expected:
            raise RuntimeError(
                f"Loaded row count mismatch for content.{table_name}: "
                f"expected {expected}, got {actual}"
            )


def load_to_staging(
    db_url: str,
    artifact: BuildArtifact,
    version_id: str | None = None,
) -> str:
    """Insert a staging dataset_version and bulk-load all content tables via pipelined INSERTs.

    Args:
        db_url: Postgres connection string.
        artifact: Built dataset artifact to load.
        version_id: Optional explicit version ID. Defaults to :func:`default_version_id`.

    Returns:
        The loaded staging ``version_id``.
    """
    target_version = version_id or default_version_id()
    staged = _prepare_staged_rows(target_version, artifact)

    with psycopg.connect(db_url) as conn, conn.transaction(), conn.cursor() as cur:
        _replace_staging_version(cur, target_version, artifact)
        _insert_staged_rows(cur, staged)
        _verify_row_counts(cur, target_version, staged)

    return target_version


def _fetch_version_ids(
    conn: psycopg.Connection[Any],
    table_name: str,
    version_id: str,
) -> set[str]:
    query = sql.SQL("SELECT id FROM content.{tbl} WHERE dataset_version = %s").format(
        tbl=sql.Identifier(table_name)
    )
    return {str(r[0]) for r in conn.execute(query, (version_id,)).fetchall()}


def _fetch_version_snapshot(conn: psycopg.Connection[Any], version_id: str) -> VersionSnapshot:
    """Load metadata, table counts, and key ID sets for one dataset_version."""
    meta = conn.execute(
        """
        SELECT id, status, openjlpt_ref, templates_hash, spec_hash
        FROM content.dataset_versions
        WHERE id = %s
        """,
        (version_id,),
    ).fetchone()
    if meta is None:
        raise ValueError(f"Dataset version {version_id!r} not found")

    counts: dict[str, int] = {}
    for tbl in CONTENT_TABLES:
        query = sql.SQL("SELECT count(*) FROM content.{tbl} WHERE dataset_version = %s").format(
            tbl=sql.Identifier(tbl)
        )
        row = conn.execute(query, (version_id,)).fetchone()
        counts[tbl] = int(row[0]) if row else 0

    return VersionSnapshot(
        version_id=str(meta[0]),
        status=str(meta[1]),
        openjlpt_ref=str(meta[2]) if meta[2] is not None else None,
        templates_hash=str(meta[3]) if meta[3] is not None else None,
        spec_hash=str(meta[4]) if meta[4] is not None else None,
        counts=counts,
        vocab_ids=_fetch_version_ids(conn, "vocab", version_id),
        template_ids=_fetch_version_ids(conn, "grammar_templates", version_id),
        form_ids=_fetch_version_ids(conn, "grammar_forms", version_id),
        vocab_pool_ids=_fetch_version_ids(conn, "vocab_candidate_pools", version_id),
        grammar_pool_ids=_fetch_version_ids(conn, "grammar_candidate_pools", version_id),
    )


def _format_id_diff(label: str, staging_ids: set[str], live_ids: set[str]) -> list[str]:
    """Format added/removed ID counts and truncated previews as Markdown bullets."""
    added = sorted(staging_ids - live_ids)
    removed = sorted(live_ids - staging_ids)
    lines = [f"- **{label}**: +{len(added)} / -{len(removed)}"]
    for heading, items in (("Added", added), ("Removed", removed)):
        if not items:
            continue
        preview = ", ".join(f"`{item}`" for item in items[:DIFF_ID_PREVIEW_LIMIT])
        overflow = len(items) - DIFF_ID_PREVIEW_LIMIT
        suffix = f" (+{overflow} more)" if overflow > 0 else ""
        lines.append(f"  - {heading}: {preview}{suffix}")
    return lines


def format_diff_markdown(
    staging: VersionSnapshot,
    live: VersionSnapshot | None,
) -> str:
    """Format a Markdown comparison between a staging dataset version and the live version.

    Args:
        staging: Snapshot of the candidate staging version.
        live: Snapshot of the currently live version, or ``None`` if none is live.

    Returns:
        Markdown summary containing row count deltas and added/removed IDs.
    """
    live_label = live.version_id if live is not None else "none"
    lines = [
        "## Dataset Version Diff",
        "",
        f"- **Staging:** `{staging.version_id}` (openjlpt_ref: `{staging.openjlpt_ref}`)",
        f"- **Live:** `{live_label}`"
        + (f" (openjlpt_ref: `{live.openjlpt_ref}`)" if live is not None else ""),
        "",
        "| Table | Live | Staging | Delta |",
        "|---|---:|---:|---:|",
    ]

    for tbl in CONTENT_TABLES:
        live_count = live.counts.get(tbl, 0) if live is not None else 0
        stg_count = staging.counts.get(tbl, 0)
        delta = stg_count - live_count
        delta_str = f"+{delta}" if delta > 0 else str(delta)
        lines.append(f"| `{tbl}` | {live_count} | {stg_count} | {delta_str} |")

    lines.extend(["", "### Key Changes"])
    live_vocab = live.vocab_ids if live is not None else set()
    live_templates = live.template_ids if live is not None else set()
    live_forms = live.form_ids if live is not None else set()
    live_vocab_pools = live.vocab_pool_ids if live is not None else set()
    live_grammar_pools = live.grammar_pool_ids if live is not None else set()

    lines.extend(_format_id_diff("Vocab", staging.vocab_ids, live_vocab))
    lines.extend(_format_id_diff("Templates", staging.template_ids, live_templates))
    lines.extend(_format_id_diff("Forms", staging.form_ids, live_forms))
    lines.extend(_format_id_diff("Vocab Pools", staging.vocab_pool_ids, live_vocab_pools))
    lines.extend(
        _format_id_diff("Grammar Pools", staging.grammar_pool_ids, live_grammar_pools)
    )
    lines.append("")
    return "\n".join(lines)


def compute_diff_markdown(
    db_url: str,
    staging_version_id: str | None = None,
) -> str:
    """Query Postgres for staging vs live versions and return a Markdown diff summary.

    Args:
        db_url: Postgres connection string.
        staging_version_id: Staging version ID to compare. If ``None``, selects
            the most recently created staging version.

    Returns:
        Formatted Markdown diff summary.

    Raises:
        ValueError: If no matching staging version exists in Postgres.
    """
    with psycopg.connect(db_url) as conn:
        if staging_version_id is None:
            row = conn.execute(
                """
                SELECT id FROM content.dataset_versions
                WHERE status = 'staging'
                ORDER BY created_at DESC
                LIMIT 1
                """
            ).fetchone()
            if row is None:
                raise ValueError("No staging dataset_version found")
            staging_version_id = str(row[0])

        staging_snap = _fetch_version_snapshot(conn, staging_version_id)
        live_row = conn.execute(
            "SELECT id FROM content.dataset_versions WHERE status = 'live' LIMIT 1"
        ).fetchone()
        live_snap = _fetch_version_snapshot(conn, str(live_row[0])) if live_row else None

    return format_diff_markdown(staging=staging_snap, live=live_snap)


def promote_version(db_url: str, version_id: str) -> None:
    """Atomically promote a staging dataset_version to live via content.promote_dataset_version.

    Args:
        db_url: Postgres connection string.
        version_id: Staging dataset version ID to promote.
    """
    with psycopg.connect(db_url) as conn, conn.transaction():
        conn.execute("SELECT content.promote_dataset_version(%s)", (version_id,))


def prune_retired_versions(db_url: str, keep: int = 3) -> int:
    """Delete retired dataset versions beyond the newest keep.

    Args:
        db_url: Postgres connection string.
        keep: Number of newest retired versions to retain.

    Returns:
        Number of retired dataset versions deleted.

    Raises:
        ValueError: If ``keep`` is negative.
    """
    if keep < 0:
        raise ValueError(f"keep must be >= 0 (got {keep})")
    with psycopg.connect(db_url) as conn, conn.transaction():
        row = conn.execute("SELECT content.prune_retired_versions(%s)", (keep,)).fetchone()
        return int(row[0]) if row else 0
