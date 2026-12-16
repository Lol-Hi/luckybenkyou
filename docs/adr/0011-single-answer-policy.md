# 0011: Single Accepted Answer Policy (v1)

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

Sentence templates such as `N1はN2`, `N1がN2`, and `N1もN2` share identical slot constraints, meaning multiple particles can be grammatical for the same sentence without disambiguating context.

## Decision

In v1, each blank accepts a single canonical answer (`answer` / `answer_kana`). To prevent unfair multiple-choice questions on particles, `data-pipeline` detects sibling templates that differ only in a particle slot and records `excluded_distractors` so sibling particles are omitted from multiple-choice options. Form questions include the target form label in `hint`, eliminating ambiguity.

## Consequences

- Keeps quiz rendering, grading, and data schemas simple in v1.
- Leaves a clear path in later versions to add context hints or multiple accepted answers.
