# Glossary

Canonical terms used across `spec/`, `data-pipeline/`, `backend/`, and `apps/`:

- **`role`**: Grammatical slot or vocabulary category. Inflectable roles: `Noun`, `Verb`, `Adjective`, `Adverb`. Structural roles: `Particle`, `Fixed`.
- **`conj_class`**: JMdict-derived conjugation class for a word (e.g. `v1`, `v5k`, `v5k-s`, `v5r-i`, `vk`, `vs`, `vs-i`, `adj-i`, `adj-ix`, `adj-na`, `n`, `adv`, `adv-to`), plus internal intermediate classes used during multi-step suffixing (`masu`, `masen`, `verb_neg`, `adj_past`, `copula_past`, `copula_neg`, `copula_neg_past`, `done`).
- **`feature`**: An individual morphological dimension (`shape`, `tense`, `polarity`, `politeness`, `voice`, `desire`).
- **`shape`**: The primary syntactic shape of a slot or form (v1: `bare`, `predicative`, `attributive`, `te`; reserved: `stem`, `cond_ba`, `cond_tara`, `volitional`, `imperative`, `adverbial`).
- **`bundle` (feature bundle)**: The complete normalized dictionary of features applicable to a `(role, shape)` pair (e.g. `{shape: "predicative", tense: "past", polarity: "neg", politeness: "polite", voice: "active"}`).
- **`bundle_id`**: Deterministic dot-joined canonical string for a feature bundle following `bundle_id_order` in `spec/forms.yaml` (e.g. `pred.past.neg.polite.active`).
- **`alias`**: A human-readable shorthand in `spec/forms.yaml` (e.g. `ta`, `nai`, `te`, `masu`, `dict`, `bare`) that expands to a partial or full feature bundle and provides a textbook-friendly hint label.
- **`slot`**: One positional element in a grammar template (`Noun`, `Verb`, `Adjective`, `Adverb`, `Particle`, or `Fixed`).
- **`pool` (candidate pool)**: A deduplicated set of vocabulary IDs satisfying a shared constraint signature (e.g. `noun[n|pn]`, `verb[vt]`), stored once and referenced by `pool_id` across grammar slots.
- **`head` / `follows`**: The slot inside a grammar template that determines the resulting grammatical role and receives outer inflection features when that grammar form is nested inside another template.
- **`dataset_version`**: Immutable identifier for a single pipeline build/load (e.g. timestamp + content hash). Only one version has `status = 'live'` at a time.
- **`excluded_distractors`**: Particles belonging to sibling templates that share the same slot structure (e.g. `は`, `が`, `も` in `N1はN2` / `N1がN2` / `N1もN2`), omitted from multiple-choice distractors under the single-answer policy.
- **`furigana segment`**: A display unit `{text, ruby?}` produced by conjugation so ruby annotations sit cleanly over kanji without covering okurigana.
