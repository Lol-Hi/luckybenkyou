import type {
  Blank,
  BlankHint,
  Choice,
  Quiz,
  QuizItem,
  QuizMode,
  QuizType,
  Segment,
} from "@luckybenkyou/api-client";

export const MIN_QUIZ_COUNT = 1;
export const MAX_QUIZ_COUNT = 20;

export const TOPIC_LABELS = {
  copula: "Copula (だ / です)",
  particles: "Particles (助詞)",
  "transitive-verbs": "Transitive Verbs",
  adjectives: "Adjectives (い / な)",
  advice: "Advice (〜ほうがいい)",
} as const satisfies Record<string, string>;

export const QUIZ_TYPE_LABELS = {
  particle: "Particle",
  form: "Conjugated form",
} as const satisfies Record<QuizType, string>;

export const QUIZ_MODE_LABELS = {
  multiple_choice: "Multiple choice",
  typed: "Typed input",
} as const satisfies Record<QuizMode, string>;

export const OPENJLPT_ATTRIBUTION =
  "Contains data from OpenJLPT (CC BY-SA 4.0), which uses JMdict and KANJIDIC2 (EDRDG), Jonathan Waller's JLPT lists, and Tatoeba.";

const TOPIC_LABEL_MAP: Readonly<Record<string, string>> = TOPIC_LABELS;

/**
 * Formats a grammar topic slug into its human-readable label, falling back to
 * title-casing hyphenated segments for unknown topics.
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

export interface BlankFill {
  readonly text: string;
  readonly state: "correct" | "incorrect" | "neutral";
}

export type QuizSessionStatus = "answering" | "reviewed" | "completed";

export interface QuizItemResult {
  readonly formId: string;
  readonly blankId: string;
  readonly userAnswer: string;
  readonly normalizedAnswer: string;
  readonly expectedAnswer: string;
  readonly expectedKana: string;
  readonly isCorrect: boolean;
  readonly item: QuizItem;
}

export interface QuizSessionState {
  readonly quiz: Quiz;
  readonly currentIndex: number;
  readonly status: QuizSessionStatus;
  readonly results: readonly QuizItemResult[];
}

export interface QuizSummary {
  readonly total: number;
  readonly answered: number;
  readonly correct: number;
  readonly accuracy: number;
  readonly accuracyPercent: number;
  readonly results: readonly QuizItemResult[];
}

/**
 * Normalizes a learner's answer using Unicode NFKC (converting full-width/half-width
 * characters) and trimming/collapsing consecutive whitespace.
 */
export function normalizeAnswer(input: string): string {
  return input.normalize("NFKC").trim().replace(/\s+/g, " ");
}

/**
 * Checks whether a learner's input matches either the canonical answer or
 * the kana reading of a blank after normalization.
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

/**
 * Initializes an immutable quiz session state from a generated Quiz.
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
 * Returns the active QuizItem for the current index, if any.
 */
export function getCurrentQuizItem(state: QuizSessionState): QuizItem | undefined {
  if (state.status === "completed") {
    return undefined;
  }
  return state.quiz.items[state.currentIndex];
}

/**
 * Evaluates and records the learner's answer for the active question.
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
 * Advances from a reviewed question to the next question or completes the session.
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
 * Returns the latest reviewed result when the session is in the reviewed state.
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
 * Returns multiple-choice options when the quiz is in multiple_choice mode and
 * the blank has at least one choice; otherwise returns null.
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
 * Builds the filled-blank display map for a reviewed question.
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
 */
export function getResultBlankHint(result: QuizItemResult): BlankHint | undefined {
  return result.item.blanks.find((candidate) => candidate.id === result.blankId)?.hint;
}
