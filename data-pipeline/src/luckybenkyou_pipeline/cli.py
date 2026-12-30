"""CLI entrypoint for LuckyBenkyou data pipeline."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Annotated, Any

import typer
from pydantic import TypeAdapter

from luckybenkyou_pipeline.fetch.openjlpt import DEFAULT_REF, FetchResult, fetch_openjlpt
from luckybenkyou_pipeline.fetch.wordnet import WordNetProvenance, ensure_wn_ja
from luckybenkyou_pipeline.load.postgres import (
    compute_diff_markdown,
    load_to_staging,
    promote_version,
    prune_retired_versions,
)
from luckybenkyou_pipeline.models.filled import FilledGrammarOutput
from luckybenkyou_pipeline.models.vocab import VocabRecord
from luckybenkyou_pipeline.process.build import BuildArtifact, build_dataset
from luckybenkyou_pipeline.process.noun_semantic_overrides import (
    LoadedSemanticOverrides,
    default_noun_overrides_path,
    load_noun_semantic_overrides,
)
from luckybenkyou_pipeline.process.noun_semantics import (
    MissingWordNetError,
    SemanticLookup,
    WnJaLookup,
)
from luckybenkyou_pipeline.process.verb_collocation_overrides import (
    VerbOverrideTable,
    default_verb_overrides_path,
    load_verb_overrides,
)
from luckybenkyou_pipeline.process.verb_collocations import (
    VerbCollocationLookup,
    WnJaVerbLookup,
)
from luckybenkyou_pipeline.spec import LoadedSpec, default_spec_dir, load_spec
from luckybenkyou_pipeline.validate.validator import (
    lint_fixed_verb_collocations,
    load_and_validate_templates,
    validate_filled_output,
    validate_vocab,
)

app = typer.Typer(
    name="pipeline",
    help="LuckyBenkyou data pipeline: fetch, build, validate, load, diff, and promote.",
    no_args_is_help=True,
)


def _default_pipeline_root() -> Path:
    """Resolve the data-pipeline root directory from CWD or package location."""
    for candidate in (Path("templates/grammar"), Path("data-pipeline/templates/grammar")):
        if candidate.is_dir():
            return candidate.resolve().parents[1]
    return Path(__file__).resolve().parents[2]


def _default_templates_dir() -> Path:
    return _default_pipeline_root() / "templates/grammar"


def _default_data_dir() -> Path:
    return _default_pipeline_root() / "data"


def _parse_levels(levels: str) -> list[str]:
    parsed = [part.strip().upper() for part in levels.split(",") if part.strip()]
    if not parsed:
        raise typer.BadParameter("At least one JLPT level is required (e.g. N5)")
    return parsed


def _require_db_url(db_url: str | None) -> str:
    resolved = db_url or os.environ.get("PIPELINE_DB_URL")
    if not resolved:
        raise typer.BadParameter(
            "Database URL is required via --db-url or PIPELINE_DB_URL environment variable"
        )
    return resolved


def _read_raw_vocab_and_ref(data_dir: Path, levels: list[str]) -> tuple[list[dict[str, Any]], str]:
    """Load raw OpenJLPT vocab entries for levels and openjlpt_ref from metadata.json."""
    raw_dir = data_dir / "raw"
    entries: list[dict[str, Any]] = []
    for level in levels:
        raw_path = raw_dir / f"{level.lower()}.json"
        if not raw_path.is_file():
            raise typer.BadParameter(
                f"Missing raw vocab file {raw_path}; run `pipeline fetch` first"
            )
        entries.extend(json.loads(raw_path.read_text(encoding="utf-8")))

    ref = "unknown"
    meta_path = raw_dir / "metadata.json"
    if meta_path.is_file():
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        ref = str(meta.get("openjlpt_ref", "unknown"))
    return entries, ref


def _write_build_outputs(artifact: BuildArtifact, data_dir: Path) -> None:
    """Write vocab.json, filled_grammar.json, and manifest.json to data_dir."""
    data_dir.mkdir(parents=True, exist_ok=True)
    vocab_payload = [v.model_dump() for v in artifact.vocab]
    (data_dir / "vocab.json").write_text(
        json.dumps(vocab_payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    filled_payload = artifact.filled.model_dump(exclude_none=True)
    (data_dir / "filled_grammar.json").write_text(
        json.dumps(filled_payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    (data_dir / "manifest.json").write_text(
        json.dumps(artifact.manifest(), ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def _load_artifact_from_disk(
    data_dir: Path,
    templates_dir: Path,
    spec_dir: Path,
) -> BuildArtifact:
    """Reconstruct a BuildArtifact from built JSON files and raw templates on disk."""
    spec = load_spec(spec_dir)
    vocab_path = data_dir / "vocab.json"
    filled_path = data_dir / "filled_grammar.json"
    manifest_path = data_dir / "manifest.json"

    for required in (vocab_path, filled_path, manifest_path):
        if not required.is_file():
            raise typer.BadParameter(f"Missing {required}; run `pipeline build` first")

    vocab = TypeAdapter(list[VocabRecord]).validate_json(vocab_path.read_text(encoding="utf-8"))
    filled = FilledGrammarOutput.model_validate_json(filled_path.read_text(encoding="utf-8"))
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    levels = sorted({t.jlpt_level for t in filled.templates})
    _, raw_templates = load_and_validate_templates(templates_dir, spec, levels=levels)

    return BuildArtifact(
        vocab=vocab,
        filled=filled,
        raw_templates=raw_templates,
        openjlpt_ref=str(manifest.get("openjlpt_ref", "unknown")),
        templates_hash=str(manifest.get("templates_hash", "")),
        spec_hash=str(manifest.get("spec_hash", spec.spec_hash)),
        semantic=manifest.get("semantic"),
    )


def _fetch_all_sources(
    levels: list[str],
    data_dir: Path,
    ref: str,
    *,
    include_wordnet: bool = True,
) -> tuple[FetchResult, WordNetProvenance | None]:
    """Fetch OpenJLPT vocabulary and (unless skipped) pinned WordNet lexicons."""
    result = fetch_openjlpt(levels=levels, data_dir=data_dir, ref=ref)
    wn_prov: WordNetProvenance | None = None
    if include_wordnet:
        wn_prov = ensure_wn_ja(data_dir)
        meta_path = data_dir / "raw" / "metadata.json"
        if meta_path.is_file():
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            meta["wordnet"] = {
                "wn_ja_lexicon": wn_prov.wn_ja_lexicon,
                "oewn_lexicon": wn_prov.oewn_lexicon,
                "wn_package_version": wn_prov.wn_package_version,
            }
            meta_path.write_text(
                json.dumps(meta, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
    return result, wn_prov


def _build_default_tagger(data_dir: Path, spec: LoadedSpec) -> SemanticLookup:
    """Construct the default WN-JA tagger or raise a CLI-friendly error if missing."""
    try:
        return WnJaLookup(wn_dir=data_dir / "wn", spec=spec)
    except MissingWordNetError as exc:
        raise typer.BadParameter(
            f"{exc}; run `pipeline fetch` first or pass --skip-semantic"
        ) from exc


def _load_noun_overrides_or_fail(
    noun_overrides_path: Path | None,
    spec: LoadedSpec,
) -> LoadedSemanticOverrides:
    """Load noun semantic overrides from disk or raise a CLI-friendly validation error."""
    resolved = noun_overrides_path or default_noun_overrides_path()
    try:
        return load_noun_semantic_overrides(resolved, spec)
    except (OSError, ValueError) as exc:
        raise typer.BadParameter(f"Invalid noun semantic overrides at {resolved}: {exc}") from exc


def _build_default_verb_lookup(data_dir: Path, spec: LoadedSpec) -> VerbCollocationLookup:
    """Construct the default WN-JA verb lookup or raise a CLI-friendly error if missing."""
    try:
        return WnJaVerbLookup(wn_dir=data_dir / "wn", spec=spec)
    except MissingWordNetError as exc:
        raise typer.BadParameter(
            f"{exc}; run `pipeline fetch` first or pass --skip-semantic"
        ) from exc


def _load_verb_overrides_or_fail(
    verb_overrides_path: Path | None,
    spec: LoadedSpec,
) -> VerbOverrideTable:
    """Load verb collocation overrides from disk or raise a CLI-friendly error."""
    resolved = verb_overrides_path or default_verb_overrides_path()
    try:
        return load_verb_overrides(resolved, spec)
    except (OSError, ValueError) as exc:
        raise typer.BadParameter(
            f"Invalid verb collocation overrides at {resolved}: {exc}"
        ) from exc


def _echo_semantic_summary(artifact: BuildArtifact) -> None:
    """Print semantic tagging counts and emit any unmatched override warnings."""
    manifest = artifact.manifest()
    if "semantic" in manifest and "report" in manifest["semantic"]:
        rep = manifest["semantic"]["report"]
        typer.echo(
            f"Semantic tagging: {rep['tagged_nouns']}/{rep['total_nouns']} nouns tagged "
            f"(overridden={rep.get('overridden_nouns', 0)}, "
            f"split={rep.get('split_nouns', 0)}, "
            f"unmatched={rep['unmatched_nouns']}, conflicts={rep['conflict_nouns']})"
        )
    if "semantic" in manifest and "verb_report" in manifest["semantic"]:
        vrep = manifest["semantic"]["verb_report"]
        typer.echo(
            f"Verb collocations: {vrep['mapped_verbs']}/{vrep['total_verbs']} verbs mapped "
            f"(split={vrep['split_verbs_expanded']}, unmapped={vrep['unmapped_verbs']})"
        )
    report = artifact.tagging_report
    if report is not None and report.unmatched_overrides:
        preview = ", ".join(report.unmatched_overrides[:10])
        suffix = (
            f" (+{len(report.unmatched_overrides) - 10} more)"
            if len(report.unmatched_overrides) > 10
            else ""
        )
        typer.echo(
            f"WARNING: {len(report.unmatched_overrides)} unmatched semantic override(s): "
            f"{preview}{suffix}",
            err=True,
        )


@app.command("fetch")
def cmd_fetch(
    levels: Annotated[str, typer.Option("--levels", help="Comma-separated JLPT levels")] = "N5",
    data_dir: Annotated[
        Path | None, typer.Option("--data-dir", help="Pipeline data directory")
    ] = None,
    ref: Annotated[str, typer.Option("--ref", help="OpenJLPT git ref")] = DEFAULT_REF,
) -> None:
    """Fetch OpenJLPT vocabulary JSON, commit metadata, and WordNet lexicons."""
    resolved_data = data_dir or _default_data_dir()
    result, wn_prov = _fetch_all_sources(
        levels=_parse_levels(levels),
        data_dir=resolved_data,
        ref=ref,
        include_wordnet=True,
    )
    wn_msg = (
        f" + WordNet ({wn_prov.wn_ja_lexicon}, {wn_prov.oewn_lexicon})"
        if wn_prov is not None
        else ""
    )
    typer.echo(
        f"Fetched {', '.join(result.levels)} "
        f"(openjlpt_ref={result.openjlpt_ref}) into {resolved_data / 'raw'}{wn_msg}"
    )


@app.command("build")
def cmd_build(
    levels: Annotated[str, typer.Option("--levels", help="Comma-separated JLPT levels")] = "N5",
    templates_dir: Annotated[
        Path | None, typer.Option("--templates-dir", help="Grammar templates directory")
    ] = None,
    data_dir: Annotated[
        Path | None, typer.Option("--data-dir", help="Pipeline data directory")
    ] = None,
    spec_dir: Annotated[
        Path | None, typer.Option("--spec-dir", help="Shared spec directory")
    ] = None,
    skip_semantic: Annotated[
        bool,
        typer.Option("--skip-semantic", help="Skip offline WN-JA semantic tagging"),
    ] = False,
    noun_overrides_path: Annotated[
        Path | None,
        typer.Option("--noun-overrides-path", help="Path to noun_semantic_overrides.json"),
    ] = None,
    verb_overrides_path: Annotated[
        Path | None,
        typer.Option("--verb-overrides-path", help="Path to verb_collocation_overrides.json"),
    ] = None,
) -> None:
    """Normalize vocab, expand templates, compute pools/candidates/siblings, and validate."""
    parsed_levels = _parse_levels(levels)
    resolved_templates = templates_dir or _default_templates_dir()
    resolved_data = data_dir or _default_data_dir()
    resolved_spec = spec_dir or default_spec_dir()

    spec = load_spec(resolved_spec)
    raw_entries, openjlpt_ref = _read_raw_vocab_and_ref(resolved_data, parsed_levels)
    if skip_semantic:
        typer.echo("WARNING: --skip-semantic enabled; nouns will remain untagged", err=True)
        tagger: SemanticLookup | None = None
        overrides: LoadedSemanticOverrides | None = None
        verb_lookup: VerbCollocationLookup | None = None
        verb_overrides: VerbOverrideTable | None = None
    else:
        tagger = _build_default_tagger(resolved_data, spec)
        overrides = _load_noun_overrides_or_fail(noun_overrides_path, spec)
        verb_lookup = _build_default_verb_lookup(resolved_data, spec)
        verb_overrides = _load_verb_overrides_or_fail(verb_overrides_path, spec)

    artifact = build_dataset(
        raw_vocab_entries=raw_entries,
        templates_dir=resolved_templates,
        spec=spec,
        levels=parsed_levels,
        openjlpt_ref=openjlpt_ref,
        tagger=tagger,
        overrides=overrides,
        verb_lookup=verb_lookup,
        verb_overrides=verb_overrides,
    )
    _write_build_outputs(artifact, resolved_data)
    manifest = artifact.manifest()
    summary = manifest["summary"]
    typer.echo(
        f"Built dataset: {summary['vocab_count']} vocab, {summary['template_count']} templates, "
        f"{summary['form_count']} forms, {summary['vocab_pool_count']} vocab pools, "
        f"{summary['grammar_pool_count']} grammar pools"
    )
    _echo_semantic_summary(artifact)


@app.command("validate")
def cmd_validate(
    templates_dir: Annotated[
        Path | None, typer.Option("--templates-dir", help="Grammar templates directory")
    ] = None,
    data_dir: Annotated[
        Path | None, typer.Option("--data-dir", help="Pipeline data directory")
    ] = None,
    spec_dir: Annotated[
        Path | None, typer.Option("--spec-dir", help="Shared spec directory")
    ] = None,
    noun_overrides_path: Annotated[
        Path | None,
        typer.Option("--noun-overrides-path", help="Path to noun_semantic_overrides.json"),
    ] = None,
    verb_overrides_path: Annotated[
        Path | None,
        typer.Option("--verb-overrides-path", help="Path to verb_collocation_overrides.json"),
    ] = None,
) -> None:
    """Validate all templates and built artifacts (if present) against spec/."""
    resolved_templates = templates_dir or _default_templates_dir()
    resolved_data = data_dir or _default_data_dir()
    resolved_spec = spec_dir or default_spec_dir()

    spec = load_spec(resolved_spec)
    _load_noun_overrides_or_fail(noun_overrides_path, spec)
    verb_overrides = _load_verb_overrides_or_fail(verb_overrides_path, spec)
    templates, _ = load_and_validate_templates(resolved_templates, spec)

    verb_lookup: VerbCollocationLookup | None = None
    try:
        verb_lookup = WnJaVerbLookup(wn_dir=resolved_data / "wn", spec=spec)
    except MissingWordNetError:
        verb_lookup = None
    lint_fixed_verb_collocations(
        templates=templates,
        spec=spec,
        verb_lookup=verb_lookup,
        verb_overrides=verb_overrides,
    )

    vocab_records: list[VocabRecord] | None = None
    vocab_path = resolved_data / "vocab.json"
    if vocab_path.is_file():
        vocab_records = TypeAdapter(list[VocabRecord]).validate_json(
            vocab_path.read_text(encoding="utf-8")
        )
        validate_vocab(vocab_records, spec)

    filled_path = resolved_data / "filled_grammar.json"
    if filled_path.is_file():
        filled_data = json.loads(filled_path.read_text(encoding="utf-8"))
        validate_filled_output(filled_data, spec, vocab=vocab_records)

    typer.echo(f"Validated {len(templates)} templates against {resolved_spec}")


@app.command("load")
def cmd_load(
    templates_dir: Annotated[
        Path | None, typer.Option("--templates-dir", help="Grammar templates directory")
    ] = None,
    data_dir: Annotated[
        Path | None, typer.Option("--data-dir", help="Pipeline data directory")
    ] = None,
    spec_dir: Annotated[
        Path | None, typer.Option("--spec-dir", help="Shared spec directory")
    ] = None,
    db_url: Annotated[
        str | None,
        typer.Option("--db-url", envvar="PIPELINE_DB_URL", help="Postgres connection URL"),
    ] = None,
    version_id: Annotated[
        str | None, typer.Option("--version-id", help="Explicit staging dataset version ID")
    ] = None,
) -> None:
    """Load built artifacts into Postgres content.* staging tables."""
    resolved_db = _require_db_url(db_url)
    resolved_templates = templates_dir or _default_templates_dir()
    resolved_data = data_dir or _default_data_dir()
    resolved_spec = spec_dir or default_spec_dir()

    artifact = _load_artifact_from_disk(resolved_data, resolved_templates, resolved_spec)
    loaded_id = load_to_staging(resolved_db, artifact, version_id=version_id)
    typer.echo(loaded_id)


@app.command("diff")
def cmd_diff(
    db_url: Annotated[
        str | None,
        typer.Option("--db-url", envvar="PIPELINE_DB_URL", help="Postgres connection URL"),
    ] = None,
    version_id: Annotated[
        str | None, typer.Option("--version-id", help="Staging dataset version ID to compare")
    ] = None,
    output: Annotated[
        Path | None, typer.Option("--output", help="Append the Markdown diff to this file")
    ] = None,
) -> None:
    """Compute a Markdown diff comparing staging vs live version, appending to --output if set."""
    resolved_db = _require_db_url(db_url)
    markdown = compute_diff_markdown(resolved_db, staging_version_id=version_id)
    if output is not None:
        output.parent.mkdir(parents=True, exist_ok=True)
        with output.open("a", encoding="utf-8") as f:
            f.write(markdown + "\n")
    typer.echo(markdown)


@app.command("promote")
def cmd_promote(
    version_id: Annotated[
        str, typer.Option("--version-id", help="Staging dataset version ID to promote")
    ],
    db_url: Annotated[
        str | None,
        typer.Option("--db-url", envvar="PIPELINE_DB_URL", help="Postgres connection URL"),
    ] = None,
) -> None:
    """Atomically promote a staging dataset_version to live."""
    resolved_db = _require_db_url(db_url)
    promote_version(resolved_db, version_id)
    typer.echo(f"Promoted {version_id} to live")


@app.command("prune")
def cmd_prune(
    keep: Annotated[
        int, typer.Option("--keep", min=0, help="Number of newest retired versions to retain")
    ] = 3,
    db_url: Annotated[
        str | None,
        typer.Option("--db-url", envvar="PIPELINE_DB_URL", help="Postgres connection URL"),
    ] = None,
) -> None:
    """Delete old retired dataset versions, keeping the newest keep."""
    resolved_db = _require_db_url(db_url)
    deleted = prune_retired_versions(resolved_db, keep=keep)
    typer.echo(f"Pruned {deleted} retired dataset version(s) (kept newest {keep})")


@app.command("all")
def cmd_all(
    levels: Annotated[str, typer.Option("--levels", help="Comma-separated JLPT levels")] = "N5",
    templates_dir: Annotated[
        Path | None, typer.Option("--templates-dir", help="Grammar templates directory")
    ] = None,
    data_dir: Annotated[
        Path | None, typer.Option("--data-dir", help="Pipeline data directory")
    ] = None,
    spec_dir: Annotated[
        Path | None, typer.Option("--spec-dir", help="Shared spec directory")
    ] = None,
    db_url: Annotated[
        str | None,
        typer.Option("--db-url", envvar="PIPELINE_DB_URL", help="Postgres connection URL"),
    ] = None,
    version_id: Annotated[
        str | None, typer.Option("--version-id", help="Explicit staging dataset version ID")
    ] = None,
    ref: Annotated[str, typer.Option("--ref", help="OpenJLPT git ref")] = DEFAULT_REF,
    promote: Annotated[
        bool, typer.Option("--promote", help="Promote loaded staging version to live")
    ] = False,
    skip_semantic: Annotated[
        bool,
        typer.Option("--skip-semantic", help="Skip WordNet fetch and offline semantic tagging"),
    ] = False,
    noun_overrides_path: Annotated[
        Path | None,
        typer.Option("--noun-overrides-path", help="Path to noun_semantic_overrides.json"),
    ] = None,
    verb_overrides_path: Annotated[
        Path | None,
        typer.Option("--verb-overrides-path", help="Path to verb_collocation_overrides.json"),
    ] = None,
) -> None:
    """Run fetch -> build -> validate, and optionally load -> diff -> promote if db-url is set."""
    resolved_db = db_url or os.environ.get("PIPELINE_DB_URL")
    if promote and not resolved_db:
        raise typer.BadParameter("--promote requires --db-url or PIPELINE_DB_URL")

    parsed_levels = _parse_levels(levels)
    resolved_templates = templates_dir or _default_templates_dir()
    resolved_data = data_dir or _default_data_dir()
    resolved_spec = spec_dir or default_spec_dir()

    fetch_result, _ = _fetch_all_sources(
        levels=parsed_levels,
        data_dir=resolved_data,
        ref=ref,
        include_wordnet=not skip_semantic,
    )
    spec = load_spec(resolved_spec)
    raw_entries, _ = _read_raw_vocab_and_ref(resolved_data, parsed_levels)
    if skip_semantic:
        typer.echo("WARNING: --skip-semantic enabled; nouns will remain untagged", err=True)
        tagger: SemanticLookup | None = None
        overrides: LoadedSemanticOverrides | None = None
        verb_lookup: VerbCollocationLookup | None = None
        verb_overrides: VerbOverrideTable | None = None
    else:
        tagger = _build_default_tagger(resolved_data, spec)
        overrides = _load_noun_overrides_or_fail(noun_overrides_path, spec)
        verb_lookup = _build_default_verb_lookup(resolved_data, spec)
        verb_overrides = _load_verb_overrides_or_fail(verb_overrides_path, spec)
    artifact = build_dataset(
        raw_vocab_entries=raw_entries,
        templates_dir=resolved_templates,
        spec=spec,
        levels=parsed_levels,
        openjlpt_ref=fetch_result.openjlpt_ref,
        tagger=tagger,
        overrides=overrides,
        verb_lookup=verb_lookup,
        verb_overrides=verb_overrides,
    )
    _write_build_outputs(artifact, resolved_data)
    _echo_semantic_summary(artifact)

    if resolved_db:
        loaded_id = load_to_staging(resolved_db, artifact, version_id=version_id)
        typer.echo(f"Loaded staging version: {loaded_id}")
        typer.echo(compute_diff_markdown(resolved_db, staging_version_id=loaded_id))
        if promote:
            promote_version(resolved_db, loaded_id)
            typer.echo(f"Promoted {loaded_id} to live")


def main() -> None:
    """Run the Typer CLI application."""
    app()
