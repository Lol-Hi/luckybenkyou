# UX Writing & Usability Patterns

> **LuckyBenkyou note:** Adapted from content-designer/ux-writing-skill (Copyright (c) 2026 Christopher Greer, MIT) and wondelai/skills (ux-heuristics, Copyright (c) 2025 Wondel.ai sp. z o.o., MIT).

Use these patterns when authoring or auditing LuckyBenkyou interface text, form validation, and usability fixes.

## Buttons, Links, and Confirmations

Use `[Verb] + [Object]` in sentence case (2–4 words). Name the outcome, not the mechanism.

| Element | Avoid | Prefer | Why |
|---|---|---|---|
| Primary action | `Submit`, `OK`, `Go` | `Start quiz`, `Save settings` | Names the exact learner outcome. |
| Destructive action | `Yes`, `Confirm` | `Discard quiz`, `Reset progress` | States the consequence before acting. |
| Cancel / back | `Cancel` | `Keep practicing`, `Back to setup` | Clarifies what stays or changes. |
| Loading state | `Start quiz` (frozen) | `Starting quiz...` | Signals progress and prevents double-taps. |

## Forms, Labels, and Empty States

- **Labels:** Use short noun phrases (`Question count`), never sentences or internal field names.
- **Placeholders:** Show format examples only (such as `e.g., 10`), never rules or required hints.
- **Inline hints:** Place persistent rules (such as `Choose 5 to 30 questions`) below the label or control.
- **Empty states:** Combine three parts: what is missing, brief context, and one clear action button.

| Empty State Part | Example |
|---|---|
| State | `No matching questions found.` |
| Context | `No items match both N3 and Past Negative.` |
| Action | `Clear filters` |

## Error Message Templates

Validate in strict order: missing → format/type → range/bounds → conflict → network/server. Preserve user input on every failure.

| Failure Type | Formula | LuckyBenkyou Example |
|---|---|---|
| Format / type | `[Field] must be [format]. Example: [example].` | `Enter a whole number of questions, like 10.` (catches `1.5`) |
| Missing required | `Select at least one [item] to continue.` | `Select at least one JLPT level to start.` |
| Range / bounds | `[Field] must be between [min] and [max].` | `Choose between 5 and 30 questions.` |
| Selection conflict | `[Why conflict happens]. [How to resolve].` | `Selected filters have no matches. Broaden level or form.` |
| Network / server | `Couldn't [action]. [Next step].` | `Couldn't load questions. Check your connection and retry.` |

## Banned Technical Jargon → Learner Language

Never expose backend identifiers, storage terms, or type-system words in `apps/web/`, `apps/mobile/`, or `packages/quiz-core/`.

| Avoid (Tech Leakage) | Use Instead (Learner Language) |
|---|---|
| `database code`, `record ID`, `enum` | `question`, `word`, `form`, `level` |
| `typed input`, `string`, `integer` | `answer`, `whole number` |
| `validation error`, `invalid input` | Specific rule (e.g., `Enter a whole number, like 10.`) |
| `null`, `undefined`, `NaN` | `none`, `missing`, or a specific prompt |
| `HTTP 500`, `ECONNREFUSED`, `timeout` | `Couldn't reach the server. Please try again.` |

## Usability Severity Scale (0–4)

Use this scale to triage playtest findings without blocking minor polish behind structural fixes.

| Rating | Meaning | Action |
|---|---|---|
| `0` | Not a usability problem | Ignore. |
| `1` | Cosmetic friction | Fix if time permits. |
| `2` | Minor delay or confusion | Schedule fix in next increment. |
| `3` | Major confusion or repeated errors | Fix before release. |
| `4` | Blocks task completion | Fix immediately. |

## Heuristic Trade-Offs

- **Flexibility vs. Error Prevention:** Prefer constrained steppers or chips over free-text boxes for bounded counts.
- **Consistency vs. Context:** Never mix "leave empty for all" and "select at least one" on one screen.
- **Minimalism vs. Clarity:** Cut filler words, but keep short inline rules needed to prevent `1.5`-style input errors.
