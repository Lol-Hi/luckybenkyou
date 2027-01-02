import type {
  Blank,
  BlankHint,
  Choice,
  Quiz,
  QuizItem,
  QuizMode,
  QuizType,
  RubySegment,
  Segment,
} from "@luckybenkyou/api-client";

/** Minimum number of questions allowed in a quiz request. */
export const MIN_QUIZ_COUNT = 2;
/** Maximum number of questions allowed in a quiz request. */
export const MAX_QUIZ_COUNT = 15;

/** Display labels keyed by canonical grammar topic slug. */
export const TOPIC_LABELS = {
  copula: "Copula (だ / です)",
  particles: "Particles (助詞)",
  "transitive-verbs": "Transitive Verbs",
  adjectives: "Adjectives (い / な)",
  advice: "Advice (〜ほうがいい)",
} as const satisfies Record<string, string>;

/** Display labels keyed by {@link QuizType}. */
export const QUIZ_TYPE_LABELS = {
  particle: "Particle",
  form: "Conjugated form",
} as const satisfies Record<QuizType, string>;

/** Display labels keyed by {@link QuizMode}. */
// Typed-input helpers (`normalizeAnswer`, `checkAnswer`, `QUIZ_MODE_LABELS`, `validateQuizCount`)
// are intentionally retained for a future increment when typed mode returns.
export const QUIZ_MODE_LABELS = {
  multiple_choice: "Multiple choice",
  typed: "Type your answer",
} as const satisfies Record<QuizMode, string>;

/** Required CC BY-SA 4.0 attribution notice for OpenJLPT-derived sentence data. */
export const OPENJLPT_ATTRIBUTION =
  "Contains data from OpenJLPT (CC BY-SA 4.0), which uses JMdict and KANJIDIC2 (EDRDG), Jonathan Waller's JLPT lists, and Tatoeba.";

const TOPIC_LABEL_MAP: Readonly<Record<string, string>> = TOPIC_LABELS;

/**
 * Formats a grammar topic slug into its human-readable label, falling back to
 * title-casing hyphenated segments for unknown topics.
 *
 * @param topic - Grammar topic slug from `/v1/meta` or quiz metadata.
 * @returns Human-readable topic label.
 */
export function formatTopicLabel(topic: string): string {
  return (
    TOPIC_LABEL_MAP[topic] ??
    topic
      .split("-")
      .map((part) => (part[0] ? part[0].toUpperCase() + part.slice(1) : part))
      .join(" ")
  );
}

/** Rendered text and visual correctness state for a filled sentence blank. */
export interface BlankFill {
  /** Surface text to display inside the blank slot. */
  readonly text: string;
  /** Visual state reflecting whether the answer was correct, incorrect, or neutral. */
  readonly state: "correct" | "incorrect" | "neutral";
}

/** Lifecycle status of an interactive quiz session. */
export type QuizSessionStatus = "answering" | "reviewed" | "completed";

/** Recorded evaluation outcome for a single answered quiz blank. */
export interface QuizItemResult {
  /** Identifier of the grammar form tested by the item. */
  readonly formId: string;
  /** Identifier of the blank that was answered. */
  readonly blankId: string;
  /** Raw answer string submitted by the learner. */
  readonly userAnswer: string;
  /** Answer string after NFKC and whitespace normalization. */
  readonly normalizedAnswer: string;
  /** Canonical surface answer for the blank. */
  readonly expectedAnswer: string;
  /** Expected kana reading for the blank. */
  readonly expectedKana: string;
  /** Whether the learner's normalized answer matched the expected answer or kana. */
  readonly isCorrect: boolean;
  /** Source quiz item associated with this result. */
  readonly item: QuizItem;
}

/** Immutable state snapshot for an in-progress or completed quiz session. */
export interface QuizSessionState {
  /** Quiz payload being practiced. */
  readonly quiz: Quiz;
  /** Zero-based index of the current question in `quiz.items`. */
  readonly currentIndex: number;
  /** Current session phase (`answering`, `reviewed`, or `completed`). */
  readonly status: QuizSessionStatus;
  /** Ordered results recorded for answered questions so far. */
  readonly results: readonly QuizItemResult[];
}

/** Aggregated score and per-item review breakdown for a quiz session. */
export interface QuizSummary {
  /** Total number of items in the quiz. */
  readonly total: number;
  /** Number of items answered so far. */
  readonly answered: number;
  /** Number of items answered correctly. */
  readonly correct: number;
  /** Accuracy ratio in the range `[0, 1]`; `0` when `total` is `0`. */
  readonly accuracy: number;
  /** Rounded integer accuracy percentage (`0` to `100`). */
  readonly accuracyPercent: number;
  /** Ordered per-item results from the session. */
  readonly results: readonly QuizItemResult[];
}

/**
 * Normalizes a learner's answer using Unicode NFKC (converting full-width/half-width
 * characters) and trimming/collapsing consecutive whitespace.
 *
 * @param input - Raw answer text entered by the learner.
 * @returns Normalized answer string suitable for comparison.
 */
export function normalizeAnswer(input: string): string {
  return input.normalize("NFKC").trim().replace(/\s+/g, " ");
}

/**
 * Checks whether a learner's input matches either the canonical answer or
 * the kana reading of a blank after normalization. Returns `false` for blank/whitespace input.
 *
 * @param input - Raw answer text submitted by the learner.
 * @param blank - Target blank containing canonical answer and kana reading.
 * @returns `true` if the normalized input matches `blank.answer` or `blank.answer_kana`.
 */
export function checkAnswer(input: string, blank: Blank): boolean {
  const normalized = normalizeAnswer(input);
  if (normalized.length === 0) {
    return false;
  }

  return (
    normalized === normalizeAnswer(blank.answer) ||
    normalized === normalizeAnswer(blank.answer_kana)
  );
}

/**
 * Renders sentence segments as plain surface text, optionally substituting filled blanks.
 *
 * @param segments - Ordered sentence segments from a {@link QuizItem}.
 * @param filledBlanks - Optional map of `blank_id` to replacement surface text.
 * @returns Concatenated plain-text sentence.
 */
export function segmentsToPlainText(
  segments: readonly Segment[],
  filledBlanks?: Readonly<Record<string, string>>,
): string {
  return segments
    .map((segment) => {
      if (segment.blank_id && filledBlanks && segment.blank_id in filledBlanks) {
        return filledBlanks[segment.blank_id] ?? segment.text;
      }
      return segment.text;
    })
    .join("");
}

/**
 * Renders sentence segments using ruby readings when present, falling back to segment text.
 *
 * @param segments - Ordered sentence segments from a {@link QuizItem}.
 * @param filledReadings - Optional map of `blank_id` to replacement reading text.
 * @returns Concatenated reading-form sentence.
 */
export function segmentsToReading(
  segments: readonly Segment[],
  filledReadings?: Readonly<Record<string, string>>,
): string {
  return segments
    .map((segment) => {
      if (segment.blank_id && filledReadings && segment.blank_id in filledReadings) {
        return filledReadings[segment.blank_id] ?? segment.text;
      }
      return segment.ruby ?? segment.text;
    })
    .join("");
}

/** Input for resolving ruby segments (readings above kanji) with flat-reading fallback. */
export interface ResolveRubySegmentsInput {
  /** Canonical surface text to display. */
  readonly text: string;
  /** Optional flat kana reading used as fallback when split segments are unavailable. */
  readonly reading?: string;
  /** Optional backend-provided ruby segments placing readings above kanji only. */
  readonly segments?: readonly RubySegment[];
}

function normalizeRubySegments(
  segments?: readonly RubySegment[],
): readonly RubySegment[] {
  if (!segments || segments.length === 0) {
    return [];
  }

  const normalized: RubySegment[] = [];
  for (const segment of segments) {
    if (segment.text.length === 0) {
      continue;
    }
    const trimmedRuby = segment.ruby?.trim() ?? "";
    normalized.push(
      trimmedRuby.length > 0
        ? { text: segment.text, ruby: trimmedRuby }
        : { text: segment.text },
    );
  }
  return normalized;
}

/**
 * Resolves ruby segments (placing readings above kanji only) for a Japanese surface string,
 * falling back to a flat whole-word reading when segments are absent, malformed, or lost
 * all ruby annotations on an alignment failure.
 *
 * @param input - Surface text, optional flat reading, and optional aligned segments.
 * @returns Ordered {@link RubySegment} runs whose concatenated `text` equals `input.text`.
 */
export function resolveRubySegments({
  text,
  reading,
  segments,
}: ResolveRubySegmentsInput): readonly RubySegment[] {
  if (text.length === 0) {
    return [];
  }

  const trimmedReading = reading?.trim() ?? "";
  const normalized = normalizeRubySegments(segments);

  if (
    normalized.length > 0 &&
    normalized.map((segment) => segment.text).join("") === text
  ) {
    const hasAnyRuby = normalized.some((segment) => Boolean(segment.ruby));
    if (hasAnyRuby || trimmedReading.length === 0 || trimmedReading === text) {
      return normalized;
    }
  }

  if (trimmedReading.length > 0 && trimmedReading !== text) {
    return [{ text, ruby: trimmedReading }];
  }

  return [{ text }];
}

/**
 * Resolves ruby segments placing readings above kanji only for a blank's canonical answer.
 *
 * @param blank - Target blank containing `answer`, `answer_kana`, and optional `answer_segments`.
 * @returns Ordered {@link RubySegment} runs for the canonical answer.
 */
export function getBlankAnswerRubySegments(
  blank: Blank,
): readonly RubySegment[] {
  return resolveRubySegments({
    text: blank.answer,
    reading: blank.answer_kana,
    segments: blank.answer_segments,
  });
}

/**
 * Resolves ruby segments placing readings above kanji only for a multiple-choice option.
 *
 * @param choice - Choice option containing `surface`, `reading`, and optional `segments`.
 * @returns Ordered {@link RubySegment} runs for the choice surface.
 */
export function getChoiceRubySegments(
  choice: Choice,
): readonly RubySegment[] {
  return resolveRubySegments({
    text: choice.surface,
    reading: choice.reading,
    segments: choice.segments,
  });
}

/**
 * Resolves ruby segments placing readings above kanji only for text placed inside a blank slot,
 * matching against the canonical answer first, then choices, then plain text.
 *
 * @param blank - Target blank containing answer and optional choice metadata.
 * @param filledText - Surface text displayed inside the blank slot.
 * @returns Ordered {@link RubySegment} runs for `filledText`.
 */
export function getFilledBlankRubySegments(
  blank: Blank,
  filledText: string,
): readonly RubySegment[] {
  if (filledText === blank.answer) {
    return getBlankAnswerRubySegments(blank);
  }
  const matchingChoice = blank.choices?.find(
    (choice) => choice.surface === filledText,
  );
  if (matchingChoice) {
    return getChoiceRubySegments(matchingChoice);
  }
  return resolveRubySegments({ text: filledText });
}

/**
 * Resolves ruby segments placing readings above kanji only for a grammar hint's dictionary form.
 *
 * @param hint - Grammar hint containing `dictionary_form`, `dictionary_reading`, and optional `dictionary_segments`.
 * @returns Ordered {@link RubySegment} runs for `hint.dictionary_form`.
 */
export function getBlankHintRubySegments(
  hint: BlankHint,
): readonly RubySegment[] {
  return resolveRubySegments({
    text: hint.dictionary_form,
    reading: hint.dictionary_reading,
    segments: hint.dictionary_segments,
  });
}

/**
 * Initializes an immutable quiz session state from a generated {@link Quiz}.
 * Immediately initializes to `"completed"` when `quiz.items` is empty.
 *
 * @param quiz - Generated quiz returned by the API.
 * @returns Initialized {@link QuizSessionState} at index `0`.
 */
export function createQuizSession(quiz: Quiz): QuizSessionState {
  return {
    quiz,
    currentIndex: 0,
    status: quiz.items.length > 0 ? "answering" : "completed",
    results: [],
  };
}

/**
 * Returns the active {@link QuizItem} for the current index, or `undefined` when
 * the session is `"completed"` or the index is out of bounds.
 *
 * @param state - Current quiz session state.
 * @returns Active {@link QuizItem}, if any.
 */
export function getCurrentQuizItem(state: QuizSessionState): QuizItem | undefined {
  if (state.status === "completed") {
    return undefined;
  }
  return state.quiz.items[state.currentIndex];
}

/**
 * Evaluates and records the learner's answer for the active question, transitioning
 * status to `"reviewed"`. Returns `state` unchanged if not in `"answering"` status or
 * if the target item or blank cannot be resolved.
 *
 * @param state - Current quiz session state.
 * @param input - Raw answer text submitted by the learner.
 * @param blankId - Optional blank ID to target; defaults to the item's first blank.
 * @returns Updated {@link QuizSessionState} with the recorded result.
 */
export function submitAnswer(
  state: QuizSessionState,
  input: string,
  blankId?: string,
): QuizSessionState {
  if (state.status !== "answering") {
    return state;
  }

  const item = state.quiz.items[state.currentIndex];
  if (!item) {
    return state;
  }

  const blank = blankId
    ? item.blanks.find((candidate) => candidate.id === blankId)
    : item.blanks[0];
  if (!blank) {
    return state;
  }

  const result: QuizItemResult = {
    formId: item.form_id,
    blankId: blank.id,
    userAnswer: input,
    normalizedAnswer: normalizeAnswer(input),
    expectedAnswer: blank.answer,
    expectedKana: blank.answer_kana,
    isCorrect: checkAnswer(input, blank),
    item,
  };

  return {
    ...state,
    status: "reviewed",
    results: [...state.results, result],
  };
}

/**
 * Advances from a `"reviewed"` question to the next question or transitions to
 * `"completed"` after the final item. Returns `state` unchanged if not `"reviewed"`.
 *
 * @param state - Current quiz session state.
 * @returns Updated {@link QuizSessionState} for the next step.
 */
export function nextQuestion(state: QuizSessionState): QuizSessionState {
  if (state.status !== "reviewed") {
    return state;
  }

  const nextIndex = state.currentIndex + 1;
  if (nextIndex >= state.quiz.items.length) {
    return {
      ...state,
      currentIndex: nextIndex,
      status: "completed",
    };
  }

  return {
    ...state,
    currentIndex: nextIndex,
    status: "answering",
  };
}

/**
 * Computes final score, accuracy, and item-by-item results for a quiz session.
 * Returns `0` accuracy when `quiz.items` is empty.
 *
 * @param state - Quiz session state to summarize.
 * @returns Aggregated {@link QuizSummary}.
 */
export function getQuizSummary(state: QuizSessionState): QuizSummary {
  const total = state.quiz.items.length;
  const answered = state.results.length;
  const correct = state.results.filter((result) => result.isCorrect).length;
  const accuracy = total > 0 ? correct / total : 0;

  return {
    total,
    answered,
    correct,
    accuracy,
    accuracyPercent: Math.round(accuracy * 100),
    results: state.results,
  };
}

/**
 * Returns the latest reviewed result when the session is in `"reviewed"` status,
 * or `undefined` otherwise.
 *
 * @param state - Current quiz session state.
 * @returns Most recent {@link QuizItemResult}, if in `"reviewed"` status.
 */
export function getLastReviewedResult(
  state: QuizSessionState,
): QuizItemResult | undefined {
  if (state.status !== "reviewed") {
    return undefined;
  }
  return state.results[state.results.length - 1];
}

/**
 * Returns multiple-choice options when the quiz is in `"multiple_choice"` mode and
 * the blank has at least one choice; returns `null` for `"typed"` mode or empty choices.
 *
 * @param mode - Active quiz answer mode.
 * @param blank - Target blank for the current question.
 * @returns Non-empty list of {@link Choice} options, or `null`.
 */
export function getActiveChoices(
  mode: QuizMode,
  blank: Blank,
): readonly Choice[] | null {
  if (
    mode !== "multiple_choice" ||
    !Array.isArray(blank.choices) ||
    blank.choices.length === 0
  ) {
    return null;
  }
  return blank.choices;
}

/**
 * Builds the filled-blank display map for a reviewed question, showing the
 * canonical answer styled as `"correct"` or `"incorrect"`.
 *
 * @param blank - Target blank that was answered.
 * @param result - Recorded evaluation result for the blank.
 * @returns Map keyed by `blank.id` for sentence rendering.
 */
export function buildReviewedBlankFill(
  blank: Blank,
  result: QuizItemResult,
): Readonly<Record<string, BlankFill>> {
  return {
    [blank.id]: {
      text: blank.answer,
      state: result.isCorrect ? "correct" : "incorrect",
    },
  };
}

/**
 * Finds the grammar hint associated with the answered blank in a quiz result.
 *
 * @param result - Recorded result for an answered quiz item.
 * @returns Matching {@link BlankHint}, or `undefined` if the blank has no hint.
 */
export function getResultBlankHint(result: QuizItemResult): BlankHint | undefined {
  return result.item.blanks.find((candidate) => candidate.id === result.blankId)?.hint;
}

/** Result of validating a learner's question-count input string. */
export type QuizCountValidationResult =
  | { readonly ok: true; readonly count: number }
  | { readonly ok: false; readonly error: string };

const DECIMAL_INPUT_RE = /^[+-]?(?:\d+\.\d*|\.\d+)$/;

/**
 * Validates a raw question-count string with root-cause error precedence:
 * empty, decimal, non-digit characters, then out-of-range bounds.
 *
 * @param raw - Raw text entered into the question count field.
 * @returns Parsed integer count when valid, or a learner-facing error message.
 */
export function validateQuizCount(raw: string): QuizCountValidationResult {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      error: `Enter how many questions you want (${MIN_QUIZ_COUNT} to ${MAX_QUIZ_COUNT}).`,
    };
  }
  if (DECIMAL_INPUT_RE.test(trimmed)) {
    return {
      ok: false,
      error: "Enter a whole number of questions, like 5.",
    };
  }
  if (!/^\d+$/.test(trimmed)) {
    return {
      ok: false,
      error: "Enter a whole number using digits only, like 5.",
    };
  }

  const count = Number.parseInt(trimmed, 10);
  if (count < MIN_QUIZ_COUNT || count > MAX_QUIZ_COUNT) {
    return {
      ok: false,
      error: `Choose between ${MIN_QUIZ_COUNT} and ${MAX_QUIZ_COUNT} questions.`,
    };
  }

  return { ok: true, count };
}

/** Operation context for formatting learner-facing API error messages. */
export type QuizApiErrorContext = "meta" | "startQuiz";

function extractHttpStatus(error: unknown): number | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    return error.status;
  }
  return undefined;
}

/**
 * Maps an API or network error into a calm, learner-facing recovery message
 * without exposing raw HTTP codes or backend internals.
 *
 * @param error - Thrown error from `createQuizApiClient` or `fetch`.
 * @param context - Whether the failure happened loading options or starting a quiz.
 * @returns Human-readable error message with a next step.
 */
export function formatQuizApiError(
  error: unknown,
  context: QuizApiErrorContext,
): string {
  const status = extractHttpStatus(error);

  if (context === "startQuiz" && (status === 404 || status === 422)) {
    return "No questions match those filters. Try selecting more topics or a different level.";
  }
  if (context === "startQuiz" && status === 400) {
    return "Couldn't start the quiz with those settings. Review your selections and try again.";
  }
  if (status === 503) {
    return context === "meta"
      ? "Quiz options are still loading on the server. Please try again in a moment."
      : "The quiz service is temporarily unavailable. Please try again in a moment.";
  }
  if (status !== undefined) {
    return context === "meta"
      ? "Couldn't load quiz options. Please try again."
      : "Couldn't start the quiz right now. Please try again.";
  }

  return context === "meta"
    ? "Couldn't load quiz options. Check your connection and try again."
    : "Couldn't reach the quiz service. Check your connection and try again.";
}
