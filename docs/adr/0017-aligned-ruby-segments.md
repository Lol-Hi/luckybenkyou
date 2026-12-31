# 0017: Kanji-Aligned Ruby Segments in the Quiz API

- **Status:** Accepted
- **Date:** 2027-01-01

## Context

Sentence body tokens (`QuizItem.segments`) render furigana exclusively over kanji spans, while filled blanks, multiple-choice options, grammar hints, and summary corrections currently carry only flat `(surface, reading)` strings. Compound forms such as `面白くない` therefore stretch `おもしろくない` across both kanji and okurigana instead of placing `おもしろ` over `面白` followed by plain `くない`.

The Go backend already computes kanji-aligned segments via `conjugation.SplitFurigana`. Duplicating kanji/kana alignment in TypeScript would risk drift between the Go API, web client, and mobile client.

## Decision

Keep the Go backend's `conjugation.SplitFurigana` as the single furigana alignment authority and extend `spec/openapi/quiz-api.v1.yaml` additively:

- **Dedicated `RubySegment` schema:** Add `RubySegment` (`text` required string, `ruby` optional string) and leave `Segment` (`text`, `ruby?`, `blank_id?`) untouched for `QuizItem.segments` so `blank_id` cannot appear on choices, answers, or hints.
- **Optional segment arrays:**
  - `Blank.answer_segments`: optional array of `RubySegment` for the canonical answer.
  - `Choice.segments`: optional array of `RubySegment` for each multiple-choice option.
  - `BlankHint.dictionary_segments`: optional array of `RubySegment` for the hint's dictionary form.
- **Contract invariants:**
  - Concatenating `text` across any non-empty `RubySegment[]` must equal its parent surface string (`Blank.answer`, `Choice.surface`, or `BlankHint.dictionary_form`).
  - Plain kana spans omit `ruby` rather than emitting empty strings.
  - All three fields remain optional so older servers and clients stay backward-compatible. Clients fall back to flat `(surface, reading)` when segment arrays are absent, fail the concatenation check, or contain zero ruby annotations despite `reading !== surface`.

### Rollout (4 PRs)

1. **Contract and codegen (this PR):** Add `RubySegment` and the three optional fields to `spec/openapi/quiz-api.v1.yaml` and commit regenerated Go and TypeScript bindings.
2. **Go backend propagation:** Preserve pre-split segments through `blanker` and `POST /v1/quizzes`.
3. **Shared quiz-core helpers and web client:** Add pure segment-resolution helpers and render kanji-only `<ruby>` annotations on web.
4. **Mobile client:** Consume the shared helpers to render kanji-aligned Flexbox ruby rows on mobile.

Because all three fields are additive and optional, backend and client deployments have zero deploy-order coupling.

## Consequences

- Kanji/kana alignment stays in one place (`backend/internal/conjugation`), with zero duplicated alignment logic in TypeScript.
- Older and newer clients and servers interoperate without breaking changes during rollout.
- Quiz JSON responses grow modestly per item to carry pre-split segment arrays.
