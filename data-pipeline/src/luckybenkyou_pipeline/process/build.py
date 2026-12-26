"""End-to-end deterministic build orchestrator from raw vocab + templates to validated output."""

from __future__ import annotations

import hashlib
import json
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from luckybenkyou_pipeline.models.filled import (
    CandidatePool,
    FilledGrammarOutput,
    TemplateMetadata,
)
from luckybenkyou_pipeline.models.vocab import VocabRecord
from luckybenkyou_pipeline.process.expand import expand_templates
from luckybenkyou_pipeline.process.grammar_pools import populate_grammar_pools
from luckybenkyou_pipeline.process.siblings import populate_excluded_distractors
from luckybenkyou_pipeline.process.vocab import normalize_vocab
from luckybenkyou_pipeline.process.vocab_pools import build_vocab_pools
from luckybenkyou_pipeline.spec import LoadedSpec
from luckybenkyou_pipeline.validate.validator import (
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

    def manifest(self) -> dict[str, Any]:
        """Build a JSON-serializable manifest summarizing hashes and entity counts.

        Returns:
            Dictionary containing provenance hashes and summary counts.
        """
        return {
            "openjlpt_ref": self.openjlpt_ref,
            "templates_hash": self.templates_hash,
            "spec_hash": self.spec_hash,
            "summary": {
                "vocab_count": len(self.vocab),
                "template_count": len(self.filled.templates),
                "form_count": len(self.filled.forms),
                "pool_count": len(self.filled.pools),
                "vocab_pool_count": len(self.filled.vocab_pools or {}),
                "grammar_pool_count": len(self.filled.grammar_pools or {}),
            },
        }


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
) -> BuildArtifact:
    """Normalize vocab, validate templates, expand forms/pools/candidates/siblings, and validate.

    Args:
        raw_vocab_entries: Raw OpenJLPT vocabulary JSON objects.
        templates_dir: Directory containing hand-authored grammar template JSON files.
        spec: Loaded contract bundle from ``spec/``.
        levels: JLPT levels to include in the built dataset.
        openjlpt_ref: OpenJLPT commit SHA or ref string for provenance.

    Returns:
        Validated :class:`BuildArtifact` ready for disk serialization or staging load.
    """
    vocab = normalize_vocab(raw_vocab_entries)
    validate_vocab(vocab, spec)

    templates, raw_templates = load_and_validate_templates(
        templates_dir=templates_dir,
        spec=spec,
        levels=levels,
    )

    vocab_pools = build_vocab_pools(templates, vocab)
    forms = expand_templates(templates, vocab, spec)
    template_levels = {t.id: t.jlpt_level for t in templates}
    forms, grammar_pools = populate_grammar_pools(forms, vocab_pools, template_levels)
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

    legacy_pools = {
        k: CandidatePool(
            id=v.id,
            role=v.role,
            constraints=v.constraints,
            vocab_ids=v.vocab_ids,
        )
        for k, v in sorted(vocab_pools.items())
    }

    filled = FilledGrammarOutput(
        spec_version=spec.spec_version,
        pools=legacy_pools,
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
    )
