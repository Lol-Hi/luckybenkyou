---
name: writing-clearly-and-concisely
description: Apply Strunk & White rules, anti-filler checks, and strict length limits to documentation, READMEs, guides, and PR descriptions.
---

# Writing Clearly and Concisely

Use this skill whenever writing or editing prose for humans. Every rule below aims for plain, direct English.

## Core Strunk & White Rules

### Composition
- **One paragraph per topic.** Begin each paragraph with a topic sentence.
- **Use active voice.** Prefer *"The pipeline loads rows"* over *"Rows are loaded by the pipeline."*
- **Put statements in positive form.** Write *"forgot"* instead of *"did not remember"*, and *"lacks"* instead of *"does not have."*
- **Use definite, specific, concrete language.** Replace vague praise with measurable facts, file paths, or commands.
- **Omit needless words.** Cut filler like *"in order to"* (`to`) and *"the question as to whether"* (`whether`).
- **Express coordinate ideas in similar form.** Keep parallel grammatical structure across list items and paired clauses.
- **Keep related words together.** Place modifiers next to the words they describe.
- **Keep one tense in summaries.** Stick to present tense for code behavior and past tense for completed events.

### Usage
- Form singular possessives with `'s` (e.g., `user's`).
- Use a comma after each item in a series of three or more.
- Enclose parenthetic expressions between commas.
- Do not join independent clauses with a comma alone; use a period or semicolon.

## LuckyBenkyou Addendum

### Length Limits
- **Scannable docs** (`README.md`, diagram captions, skills, PR summaries): 20 words max per sentence, 3 sentences max per paragraph.
- **Technical dev-guides** (`docs/dev-guide.md`, `docs/dev-guides/*.md`, `docs/data-model.md`): 35 words max per sentence, 4 sentences max per paragraph.
- **Scope:** Applies to prose paragraphs, bullet items (each bullet counts as one paragraph), and diagram captions.
- **Exemptions:** Markdown tables, code blocks, headings, and quoted CLI commands are exempt.

### Purpose-First ("Why over What")
- **Lead with why:** Explain what a section or model is for before naming functions or fields.
- **Keep UI docs high-level:** Describe roles and interactions instead of hex colors, layout sizes, font files, or widget lists.
- **Action-first bullets:** State the plain-English action before naming the function called in prose.
- **Avoid overlap:** Show structure in diagrams or tables, and use prose for purpose and reasoning.
- **Cut implementation trivia:** Omit internal helpers, constants, minor fallbacks, and routine error checks unless a failure rule is a contract.
- **Phrase checks as guarantees:** Explain what the contract does, link to it, and write *"checks that"* or *"ensures that."*

### Plain Vocabulary
- **Use everyday English:** Replace dense words with simple terms, and describe files by what they provide instead of dumping paths.
- **Explain domain terms:** Define unavoidable codebase terms (such as `lexeme`, `snapshot`, `MSW`, or `PCG`) in plain English on first use.
- **Use descriptive names:** Write plain names in human-facing text instead of internal tags like `WP3` or stage numbers.

| Avoid | Prefer |
|---|---|
| `multi-POS` | multiple parts of speech |
| `deduplicate` | remove duplicates / avoid duplicates |
| `canonical` | standard |
| `provenance` | version tracking |
| `coalesce` | merge |
| `conformance` | matches |

### Dev-Guide Tone & Examples
Write in plain developer-to-developer English.
Explain what the code does and why using simple words first, and define domain terms inline only when needed.
Never trade accuracy or causal clarity for telegraphic compression, and never add chatty padding.

| Avoid (code-dump / opaque) | Prefer (purpose-first / plain English) |
|---|---|
| `resolve_result()` evaluates `follows` links to compute `result_features` and a collision-free `form_id`. | `FollowResult` copies grammatical properties from a head slot, while `ExplicitResult` sets fixed properties directly. |
| `_resolve_commit_ref()` queries GitHub; on failure `fetch_openjlpt()` falls back to `"{ref}:{etag}"` and returns `FetchResult`. | `fetch_openjlpt()` downloads level files and saves the upstream commit hash (or CDN ETag) so datasets stay traceable. |
| `components/sketch/` wraps `sketch-kit` into `SketchButton`, `SketchSlider`, and `SketchStamp` over `32px` `#fff9db` paper. | `components/sketch/` wraps `sketch-kit` into reusable SVG controls so styling stays separate from quiz logic. |

### Anti-AI-Filler Rules (adapted from `humanizer`)
- **Ban puffery:** Avoid *robust, seamless, pivotal, crucial, comprehensive, groundbreaking, tapestry, delve, leverage, foster, empower,* and *streamline*.
- **Drop trailing `-ing` filler:** Cut empty participial tails like *"...ensuring reliability"* or *"...showcasing key features."*
- **Avoid `"Not X, but Y"` framing:** Cut `"It's not just X, it's Y"` unless both halves state real facts.
- **Avoid forced triads:** Do not pad lists to three items for rhythm alone.
- **Keep em-dashes sparse:** Prefer commas, parentheses, or short sentences over em-dashes (`—`).
- **No conversational filler:** Start directly with content; omit *"Here is..."*, *"Overall..."*, or *"That is the real win."*

### Code Brevity
- Link to source files instead of pasting code.
- Keep inline snippets to 15 lines or fewer, reserved for contracts or tricky logic.

> **LuckyBenkyou note:** Adapted from `obra/the-elements-of-style` (Public Domain, William Strunk Jr., 1918) with anti-filler rules from `blader/humanizer` (MIT License, Copyright (c) 2025 Siqi Chen).
