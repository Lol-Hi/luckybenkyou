import json
from pathlib import Path
from pydantic import TypeAdapter

from models.grammar import (
    ExpandedFormSlotRecord,
    ProcessedGrammarRecord,
    RawGrammarRecord,
)
from models.vocab import VocabRecord

DATA_DIR: Path = Path("data")
TEMPLATES_DIR: Path = Path("templates")


class TemplateSlotFiller:
    def __init__(
        self,
        full_vocab: list[VocabRecord],
        full_grammar: list[ProcessedGrammarRecord],
    ):
        """
        Groups vocab and expanded grammar records by grammatical role
        so each slot only evaluates candidates matching its role.
        """
        self.vocabs_by_role: dict[str, list[VocabRecord]] = {}
        for vocab in full_vocab:
            self.vocabs_by_role.setdefault(vocab.role, []).append(vocab)

        self.gforms_by_role: dict[str, list[ProcessedGrammarRecord]] = {}
        for gform in full_grammar:
            self.gforms_by_role.setdefault(gform.result.role, []).append(gform)

    def fill_slots(self, template: ProcessedGrammarRecord) -> ProcessedGrammarRecord:
        filled_slots = []
        for slot in template.slots:
            if isinstance(slot, ExpandedFormSlotRecord):
                vocab_ids = [
                    vocab.id
                    for vocab in self.vocabs_by_role.get(slot.role, [])
                    if slot.matches_vocab(vocab)
                ]
                grammar_ids = [
                    gform.id
                    for gform in self.gforms_by_role.get(slot.role, [])
                    if slot.matches_grammar(gform)
                ]
                filled_slots.append(slot.model_copy(update={"valid_ids": vocab_ids + grammar_ids}))
            else:
                filled_slots.append(slot)
        return template.model_copy(update={"slots": filled_slots})


def read_grammar_templates() -> list[RawGrammarRecord]:
    templates_path = TEMPLATES_DIR / "grammar_templates.json"
    return TypeAdapter(list[RawGrammarRecord]).validate_json(
        templates_path.read_text(encoding="utf-8")
    )


def read_vocab_records() -> list[VocabRecord]:
    vocab_path = DATA_DIR / "vocab-n5.json"
    return TypeAdapter(list[VocabRecord]).validate_json(
        vocab_path.read_text(encoding="utf-8")
    )


def save_processed_grammar(processed_grammar: list[ProcessedGrammarRecord]):
    out_file = DATA_DIR / "filled_grammar.json"
    grammar_json = json.dumps(
        [record.model_dump() for record in processed_grammar],
        ensure_ascii=False,
        indent=2,
    )
    out_file.write_text(grammar_json, encoding="utf-8")


def process_grammar():
    """
    Takes grammar templates, expands them into all valid form combinations,
    and populates each slot with matching vocab and grammar IDs.
    """
    grammar_templates = read_grammar_templates()
    vocab_records = read_vocab_records()

    expanded_grammar: list[ProcessedGrammarRecord] = []
    for template in grammar_templates:
        expanded_grammar.extend(template.expand_record())

    slot_filler = TemplateSlotFiller(vocab_records, expanded_grammar)
    processed_grammar = [
        slot_filler.fill_slots(template) for template in expanded_grammar
    ]

    save_processed_grammar(processed_grammar)


if __name__ == "__main__":
    process_grammar()
