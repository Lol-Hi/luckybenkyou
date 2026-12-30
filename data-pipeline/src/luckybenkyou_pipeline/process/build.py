"""End-to-end deterministic build orchestrator from raw vocab + templates to validated output."""

from __future__ import annotations

import hashlib
import json
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from luckybenkyou_pipeline.models.filled import (
    FilledGrammarOutput,
    TemplateMetadata,
)
from luckybenkyou_pipeline.models.template import (
    AdjectiveSlot,
    AdverbSlot,
    NounSlot,
    VerbSlot,
)
from luckybenkyou_pipeline.models.vocab import VocabRecord
from luckybenkyou_pipeline.process.collocations import (
    extract_collocated_slot_meta,
    populate_collocations,
)
from luckybenkyou_pipeline.process.expand import expand_templates
from luckybenkyou_pipeline.process.grammar_pools import populate_grammar_pools
from luckybenkyou_pipeline.process.noun_semantic_overrides import LoadedSemanticOverrides
from luckybenkyou_pipeline.process.noun_semantics import (
    SemanticLookup,
    TaggingReport,
    tag_nouns,
)
from luckybenkyou_pipeline.process.siblings import populate_excluded_distractors
from luckybenkyou_pipeline.process.verb_collocation_overrides import (
    VerbOverrideTable,
    verb_overrides_from_models,
)
from luckybenkyou_pipeline.process.verb_collocations import (
    FixtureVerbLookup,
    VerbCollocationLookup,
    VerbCollocationTable,
    resolve_verb_collocations,
)
from luckybenkyou_pipeline.process.vocab import normalize_vocab
from luckybenkyou_pipeline.process.vocab_pools import build_vocab_pools
from luckybenkyou_pipeline.spec import LoadedSpec
from luckybenkyou_pipeline.validate.validator import (
    ValidationIssueError,
    lint_fixed_verb_collocations,
    load_and_validate_templates,
    validate_filled_output,
    validate_vocab,
)


@dataclass(frozen=True)
class BuildArtifact:
    """Complete deterministic output of a pipeline build.

    Attributes:
        vocab: Normalized vocabulary records.
        filled: Validated filled grammar output document.
        raw_templates: Raw template JSON objects keyed by template ID.
        openjlpt_ref: OpenJLPT ref recorded from fetch metadata.
        templates_hash: Deterministic SHA-256 hash of ``raw_templates``.
        spec_hash: Combined SHA-256 hash of ``spec/`` files.
    """

    vocab: list[VocabRecord]
    filled: FilledGrammarOutput
    raw_templates: dict[str, dict[str, Any]]
    openjlpt_ref: str
    templates_hash: str
    spec_hash: str
    semantic: dict[str, Any] | None = None
    tagging_report: TaggingReport | None = None

    def manifest(self) -> dict[str, Any]:
        """Build a JSON-serializable manifest summarizing hashes and entity counts.

        Returns:
            Dictionary containing provenance hashes and summary counts.
        """
        payload: dict[str, Any] = {
            "openjlpt_ref": self.openjlpt_ref,
            "templates_hash": self.templates_hash,
            "spec_hash": self.spec_hash,
            "summary": {
                "vocab_count": len(self.vocab),
                "template_count": len(self.filled.templates),
                "form_count": len(self.filled.forms),
                "vocab_pool_count": len(self.filled.vocab_pools),
                "grammar_pool_count": len(self.filled.grammar_pools),
            },
        }
        if self.semantic is not None:
            payload["semantic"] = self.semantic
        return payload


def compute_templates_hash(raw_templates: dict[str, dict[str, Any]]) -> str:
    """Compute a deterministic SHA-256 hash of canonicalized raw templates.

    Args:
        raw_templates: Mapping from template ID to raw template JSON object.

    Returns:
        Lowercase SHA-256 hex digest.
    """
    canonical = json.dumps(
        [raw_templates[k] for k in sorted(raw_templates)],
        sort_keys=True,
        ensure_ascii=False,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def build_dataset(
    raw_vocab_entries: Sequence[dict[str, Any]],
    templates_dir: Path,
    spec: LoadedSpec,
    levels: Sequence[str],
    openjlpt_ref: str = "unknown",
    tagger: SemanticLookup | None = None,
    overrides: LoadedSemanticOverrides | None = None,
    verb_lookup: VerbCollocationLookup | None = None,
    verb_overrides: VerbOverrideTable | None = None,
) -> BuildArtifact:
    """Normalize vocab, validate templates, expand forms/pools/candidates/siblings, and validate.

    Args:
        raw_vocab_entries: Raw OpenJLPT vocabulary JSON objects.
        templates_dir: Directory containing hand-authored grammar template JSON files.
        spec: Loaded contract bundle from ``spec/``.
        levels: JLPT levels to include in the built dataset.
        openjlpt_ref: OpenJLPT commit SHA or ref string for provenance.
        tagger: Optional offline semantic tagger applied to normalized nouns.
        overrides: Optional validated semantic overrides and sense splits.
        verb_lookup: Optional offline verb collocation lookup.
        verb_overrides: Optional validated verb collocation overrides and splits.

    Returns:
        Validated :class:`BuildArtifact` ready for disk serialization or staging load.

    Raises:
        ValueError: If overrides are provided when ``tagger`` is ``None``.
    """
    if (
        overrides is not None or verb_overrides is not None or verb_lookup is not None
    ) and tagger is None:
        raise ValueError(
            "semantic/verb overrides and lookups cannot be applied when tagger is None"
        )

    vocab = normalize_vocab(raw_vocab_entries)
    semantic_meta: dict[str, Any] | None = None
    tagging_report: TaggingReport | None = None
    collocation_table: VerbCollocationTable | None = None
    if tagger is not None:
        vocab, tagging_report = tag_nouns(vocab, tagger, spec, overrides=overrides)
        semantic_meta = {**tagger.provenance(), "report": tagging_report.summary()}
        if overrides is not None:
            semantic_meta["noun_overrides_sha256"] = overrides.sha256
            semantic_meta["noun_override_count"] = len(overrides.overrides)
        if verb_lookup is not None or verb_overrides is not None:
            eff_lookup = verb_lookup or FixtureVerbLookup({})
            eff_overrides = verb_overrides or verb_overrides_from_models([], spec)
            vocab, collocation_table, verb_report = resolve_verb_collocations(
                vocab, eff_lookup, eff_overrides, spec
            )
            semantic_meta["verb_anchor_map_sha256"] = eff_lookup.provenance().get(
                "anchor_map_sha256"
            )
            semantic_meta["verb_overrides_sha256"] = eff_overrides.sha256
            semantic_meta["verb_override_count"] = eff_overrides.count
            semantic_meta["verb_report"] = verb_report.to_dict()
    validate_vocab(vocab, spec)

    templates, raw_templates = load_and_validate_templates(
        templates_dir=templates_dir,
        spec=spec,
        levels=levels,
    )
    if collocation_table is not None:
        lint_fixed_verb_collocations(
            templates=templates,
            spec=spec,
            collocation_table=collocation_table,
            vocab=vocab,
        )

    try:
        vocab_pools = build_vocab_pools(templates, vocab)
    except ValueError as exc:
        raise ValidationIssueError(str(exc)) from exc
    forms = expand_templates(templates, vocab, spec)
    template_levels = {t.id: t.jlpt_level for t in templates}
    no_nesting_slots = {
        (t.id, s.id)
        for t in templates
        for s in t.slots
        if isinstance(s, (NounSlot, VerbSlot, AdjectiveSlot, AdverbSlot)) and not s.allow_nesting
    }
    forms, grammar_pools = populate_grammar_pools(
        forms,
        vocab_pools,
        template_levels,
        tag_closures=spec.semantic_closures,
        no_nesting_slots=no_nesting_slots,
    )
    collocated_meta = extract_collocated_slot_meta(templates)
    forms, vocab_pools, grammar_pools = populate_collocations(
        forms=forms,
        vocab=vocab,
        vocab_pools=vocab_pools,
        grammar_pools=grammar_pools,
        collocated_meta=collocated_meta,
        template_levels=template_levels,
        no_nesting_slots=no_nesting_slots,
        collocation_table=collocation_table,
        spec=spec,
    )
    forms = populate_excluded_distractors(forms)

    template_meta = [
        TemplateMetadata(
            id=t.id,
            written=t.written,
            jlpt_level=t.jlpt_level,
            topics=t.topics,
            description=t.description,
        )
        for t in templates
    ]

    filled = FilledGrammarOutput(
        spec_version=spec.spec_version,
        vocab_pools=dict(sorted(vocab_pools.items())),
        grammar_pools=grammar_pools,
        templates=template_meta,
        forms=forms,
    )
    validate_filled_output(filled, spec, vocab=vocab)

    return BuildArtifact(
        vocab=vocab,
        filled=filled,
        raw_templates=raw_templates,
        openjlpt_ref=openjlpt_ref,
        templates_hash=compute_templates_hash(raw_templates),
        spec_hash=spec.spec_hash,
        semantic=semantic_meta,
        tagging_report=tagging_report,
    )
