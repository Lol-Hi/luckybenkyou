---
name: ux-writing-and-heuristics
description: Write and review user-facing copy, selection semantics, form validation, and error states across web, mobile, and shared quiz labels.
---

# UX Writing and Usability Heuristics

> **LuckyBenkyou note:** Adapted from content-designer/ux-writing-skill (Copyright (c) 2026 Christopher Greer, MIT) and wondelai/skills (ux-heuristics, Copyright (c) 2025 Wondel.ai sp. z o.o., MIT), drawing on Jakob Nielsen's 10 Usability Heuristics and Steve Krug's *Don't Make Me Think*.

Apply these rules whenever authoring or reviewing UI copy, selection flows, and form validation in LuckyBenkyou.

## Scope & Precedence

- **Targets:** User-facing copy, control semantics, and validation in `apps/web/`, `apps/mobile/`, and `packages/quiz-core/`.
- **Prose docs:** Follow [`writing-clearly-and-concisely`](../writing-clearly-and-concisely/SKILL.md) for READMEs, guides, and PR descriptions.
- **Platform mechanics:** Defer HTML/CSS/a11y mechanics to `modern-web-guidance` and `chrome-devtools`, and native UI to the Expo plugin.

## UX Writing Standards

- **Four quality pillars:** Keep every string purposeful, concise, conversational, and clear.
- **Zero technical leakage:** Use plain Japanese-learner words. Ban internal jargon like `database code`, `typed input`, `schema`, `enum`, `null`, or raw HTTP codes.
- **Buttons and links:** Use outcome-focused `[Verb] + [Object]` labels in sentence case, ideally two to four words.
- **Labels and placeholders:** Write concise noun-phrase labels. Reserve placeholders for format examples, never instructions or missing labels.
- **Empty and loading states:** Empty states state what is missing, why, and the next action. Loading buttons show progress text like `Starting...`.
- **Calm error tone:** Never blame the learner or use generic placeholders like `Something went wrong`.
- **Accessible copy:** Make labels, helper text, and error messages clear when read aloud by screen readers.
- **Multi-pass edit:** Review every string for clarity, conciseness, plain language, and accessibility.

## Usability Heuristics

- **Core premise:** Users scan, satisfice, and muddle through. Interfaces must be self-evident (*Don't Make Me Think*) without wordy instructions.
- **System status (#1):** Show loading, disabled, and saved states promptly.
- **Real-world match (#2):** Speak the learner's language, not backend or database internals.
- **User control (#3):** Provide clear back, reset, and retry paths without losing progress.
- **Consistency (#4):** Keep labels, control meanings, and layout patterns uniform across screens and platforms.
- **Error prevention (#5):** Constrain inputs before validation errors can happen.
- **Recognition over recall (#6):** Keep options and valid ranges visible instead of relying on memory.
- **Minimalist design (#8):** Cut half the words; remove happy-talk and redundant hints.
- **Diagnose and recover (#9):** Explain errors in plain language with a concrete fix.
- **Explicit exclusions:** Skip deep e-commerce Trunk Test checks (breadcrumbs, global search) and subscription dark-pattern audits.

## Selection & Form Validation Invariants

- **One selection model per form:** Never mix "leave unchecked for all" with "select at least one" across sibling filter groups. Prefer explicit defaults or an explicit `All` option.
- **Prevent before validating:** Constrain inputs with `inputMode`, `step`, steppers, or chips for bounded values.
- **Strict error precedence:** Validate in order: missing, format or type, range bounds, cross-field conflict, then server errors.
- **No generic fallthrough:** Never show a generic error when a specific rule (such as `1.5` in an integer field) fails.
- **Error wording formula:** Format every error as `[What failed]. [Expected rule or example]. [How to fix].`
- **Validation timing & recovery:** Validate on blur or submit, and clear errors as the user edits. Preserve user input and place errors inline (`aria-describedby` on web, inline helper on mobile).

## Reference (Load On Demand)

- **Patterns & triage guide:** [`references/patterns.md`](references/patterns.md)

## Self-Review Pass (Before Verification)

- **Selection consistency:** Do all filter groups on the screen share one clear selection model?
- **Zero tech jargon:** Is every label, hint, and error free of code, database, or type terms?
- **Root-cause errors:** Does an invalid input like `1.5` trigger a specific, actionable fix?
- **Action-clear controls:** Do buttons use `[Verb] + [Object]` and explicit loading states?
- **Preserved state:** Do failed submissions keep user inputs intact with inline errors?
- **Cross-platform parity:** Do shared labels and bounds in `packages/quiz-core/` match both web and mobile?
