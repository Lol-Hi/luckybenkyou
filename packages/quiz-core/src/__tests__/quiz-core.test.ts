import type { Blank, Quiz, Segment } from "@luckybenkyou/api-client";
import { describe, expect, it } from "vitest";
import {
  MAX_QUIZ_COUNT,
  MIN_QUIZ_COUNT,
  OPENJLPT_ATTRIBUTION,
  QUIZ_MODE_LABELS,
  QUIZ_TYPE_LABELS,
  TOPIC_LABELS,
  buildReviewedBlankFill,
  checkAnswer,
  createQuizSession,
  formatQuizApiError,
  formatTopicLabel,
  getActiveChoices,
  getBlankAnswerRubySegments,
  getBlankHintRubySegments,
  getChoiceRubySegments,
  getCurrentQuizItem,
  getFilledBlankRubySegments,
  getLastReviewedResult,
  getQuizSummary,
  getResultBlankHint,
  nextQuestion,
  normalizeAnswer,
  resolveRubySegments,
  segmentsToPlainText,
  segmentsToReading,
  submitAnswer,
  validateQuizCount,
} from "../index.js";

const SAMPLE_SEGMENTS: Segment[] = [
  { text: "水", ruby: "みず" },
  { text: "____", blank_id: "b1" },
  { text: "飲", ruby: "の" },
  { text: "みました" },
];

const FORM_BLANK: Blank = {
  id: "b1",
  type: "form",
  answer: "寝た",
  answer_kana: "ねた",
  hint: {
    dictionary_form: "寝る",
    dictionary_reading: "ねる",
    target_label: "た-form",
  },
};

const PARTICLE_BLANK: Blank = {
  id: "b1",
  type: "particle",
  answer: "を",
  answer_kana: "を",
  choices: [
    { surface: "を", reading: "を" },
    { surface: "が", reading: "が" },
  ],
};

const SAMPLE_QUIZ: Quiz = {
  id: "quiz_42",
  dataset_version: "2026-12-01T03:00:00Z_a1b2c3d",
  mode: "typed",
  items: [
    {
      form_id: "n1-wo-v1",
      seed: 42001,
      segments: SAMPLE_SEGMENTS,
      blanks: [PARTICLE_BLANK],
    },
    {
      form_id: "v-hou-ga-ii",
      seed: 42002,
      segments: [{ text: "____", blank_id: "b1" }, { text: "ほうがいいです" }],
      blanks: [FORM_BLANK],
    },
  ],
};

describe("normalizeAnswer", () => {
  it("trims and collapses ASCII and full-width whitespace", () => {
    expect(normalizeAnswer("  \u3000を\t\n  ")).toBe("を");
    expect(normalizeAnswer("寝た\u3000\u3000ほうがいい")).toBe("寝た ほうがいい");
  });

  it("normalizes full-width and half-width forms via NFKC", () => {
    expect(normalizeAnswer("Ｎ５")).toBe("N5");
    expect(normalizeAnswer("ﾃｽﾄ")).toBe("テスト");
  });
});

describe("checkAnswer", () => {
  it("accepts exact kanji answer or kana answer after normalization", () => {
    expect(checkAnswer("寝た", FORM_BLANK)).toBe(true);
    expect(checkAnswer("  ねた\u3000", FORM_BLANK)).toBe(true);
    expect(checkAnswer("を", PARTICLE_BLANK)).toBe(true);
  });

  it("rejects empty or incorrect answers", () => {
    expect(checkAnswer("", FORM_BLANK)).toBe(false);
    expect(checkAnswer("\u3000  ", FORM_BLANK)).toBe(false);
    expect(checkAnswer("寝る", FORM_BLANK)).toBe(false);
    expect(checkAnswer("が", PARTICLE_BLANK)).toBe(false);
  });
});

describe("segment helpers", () => {
  it("converts segments to plain text with optional blank substitution", () => {
    expect(segmentsToPlainText(SAMPLE_SEGMENTS)).toBe("水____飲みました");
    expect(segmentsToPlainText(SAMPLE_SEGMENTS, { b1: "を" })).toBe("水を飲みました");
  });

  it("converts segments to full kana reading with optional blank substitution", () => {
    expect(segmentsToReading(SAMPLE_SEGMENTS)).toBe("みず____のみました");
    expect(segmentsToReading(SAMPLE_SEGMENTS, { b1: "を" })).toBe("みずをのみました");
  });
});

describe("quiz session helpers", () => {
  it("tracks answering, review, progression, and summary", () => {
    let session = createQuizSession(SAMPLE_QUIZ);
    expect(session.status).toBe("answering");
    expect(session.currentIndex).toBe(0);
    expect(getCurrentQuizItem(session)?.form_id).toBe("n1-wo-v1");

    // Guard: nextQuestion is a no-op before answering
    expect(nextQuestion(session)).toBe(session);

    session = submitAnswer(session, "を");
    expect(session.status).toBe("reviewed");
    expect(session.results).toHaveLength(1);
    expect(session.results[0]?.isCorrect).toBe(true);

    // Guard: double submit is ignored while reviewed
    expect(submitAnswer(session, "が")).toBe(session);

    session = nextQuestion(session);
    expect(session.status).toBe("answering");
    expect(session.currentIndex).toBe(1);
    expect(getCurrentQuizItem(session)?.form_id).toBe("v-hou-ga-ii");

    // Submit kana answer on second question
    session = submitAnswer(session, "ねた");
    expect(session.status).toBe("reviewed");
    expect(session.results[1]?.isCorrect).toBe(true);

    session = nextQuestion(session);
    expect(session.status).toBe("completed");
    expect(getCurrentQuizItem(session)).toBeUndefined();

    const summary = getQuizSummary(session);
    expect(summary.total).toBe(2);
    expect(summary.answered).toBe(2);
    expect(summary.correct).toBe(2);
    expect(summary.accuracy).toBe(1);
    expect(summary.accuracyPercent).toBe(100);
  });

  it("handles incorrect answers and empty quizzes gracefully", () => {
    let session = createQuizSession(SAMPLE_QUIZ);
    session = submitAnswer(session, "が");
    session = nextQuestion(session);
    session = submitAnswer(session, "寝る");
    session = nextQuestion(session);

    const summary = getQuizSummary(session);
    expect(summary.correct).toBe(0);
    expect(summary.accuracy).toBe(0);
    expect(summary.accuracyPercent).toBe(0);

    const emptySession = createQuizSession({
      ...SAMPLE_QUIZ,
      items: [],
    });
    expect(emptySession.status).toBe("completed");
    expect(getQuizSummary(emptySession)).toEqual({
      total: 0,
      answered: 0,
      correct: 0,
      accuracy: 0,
      accuracyPercent: 0,
      results: [],
    });
  });
});

describe("domain constants and labels", () => {
  it("exports quiz count bounds, labels, and OpenJLPT attribution", () => {
    expect(MIN_QUIZ_COUNT).toBe(2);
    expect(MAX_QUIZ_COUNT).toBe(15);
    expect(TOPIC_LABELS).toEqual({
      copula: "Copula (だ / です)",
      particles: "Particles (助詞)",
      "transitive-verbs": "Transitive Verbs",
      adjectives: "Adjectives (い / な)",
      advice: "Advice (〜ほうがいい)",
    });
    expect(QUIZ_TYPE_LABELS).toEqual({
      particle: "Particle",
      form: "Conjugated form",
    });
    expect(QUIZ_MODE_LABELS).toEqual({
      multiple_choice: "Multiple choice",
      typed: "Type your answer",
    });
    expect(OPENJLPT_ATTRIBUTION).toContain("OpenJLPT (CC BY-SA 4.0)");
    expect(OPENJLPT_ATTRIBUTION).toContain("JMdict and KANJIDIC2 (EDRDG)");
  });

  it("formats known topic slugs and title-cases unknown hyphenated slugs", () => {
    expect(formatTopicLabel("copula")).toBe("Copula (だ / です)");
    expect(formatTopicLabel("transitive-verbs")).toBe("Transitive Verbs");
    expect(formatTopicLabel("conditional-clauses")).toBe("Conditional Clauses");
    expect(formatTopicLabel("")).toBe("");
  });
});

describe("session view-model selectors", () => {
  it("returns the latest result only while session status is reviewed", () => {
    let session = createQuizSession(SAMPLE_QUIZ);
    expect(getLastReviewedResult(session)).toBeUndefined();

    session = submitAnswer(session, "を");
    expect(getLastReviewedResult(session)).toEqual(session.results[0]);

    session = nextQuestion(session);
    expect(getLastReviewedResult(session)).toBeUndefined();

    session = submitAnswer(session, "ねた");
    expect(getLastReviewedResult(session)).toEqual(session.results[1]);

    session = nextQuestion(session);
    expect(session.status).toBe("completed");
    expect(getLastReviewedResult(session)).toBeUndefined();
  });

  it("returns active choices only for multiple_choice mode with non-empty choices", () => {
    expect(getActiveChoices("multiple_choice", PARTICLE_BLANK)).toEqual(
      PARTICLE_BLANK.choices,
    );
    expect(getActiveChoices("typed", PARTICLE_BLANK)).toBeNull();
    expect(getActiveChoices("multiple_choice", FORM_BLANK)).toBeNull();
    expect(
      getActiveChoices("multiple_choice", {
        ...PARTICLE_BLANK,
        choices: [],
      }),
    ).toBeNull();
  });

  it("builds reviewed blank fills with correct or incorrect state", () => {
    let session = createQuizSession(SAMPLE_QUIZ);
    session = submitAnswer(session, "を");
    const correctResult = getLastReviewedResult(session);
    if (!correctResult) {
      throw new Error("Expected a reviewed result for correct answer.");
    }
    expect(buildReviewedBlankFill(PARTICLE_BLANK, correctResult)).toEqual({
      b1: { text: "を", state: "correct" },
    });

    let incorrectSession = createQuizSession(SAMPLE_QUIZ);
    incorrectSession = submitAnswer(incorrectSession, "が");
    const incorrectResult = getLastReviewedResult(incorrectSession);
    if (!incorrectResult) {
      throw new Error("Expected a reviewed result for incorrect answer.");
    }
    expect(buildReviewedBlankFill(PARTICLE_BLANK, incorrectResult)).toEqual({
      b1: { text: "を", state: "incorrect" },
    });
  });

  it("extracts the blank hint matching the result blankId", () => {
    let session = createQuizSession(SAMPLE_QUIZ);
    session = submitAnswer(session, "を");
    const firstResult = session.results[0];
    if (!firstResult) {
      throw new Error("Expected first quiz result.");
    }
    expect(getResultBlankHint(firstResult)).toBeUndefined();

    session = nextQuestion(session);
    session = submitAnswer(session, "ねた");
    const secondResult = session.results[1];
    if (!secondResult) {
      throw new Error("Expected second quiz result.");
    }
    expect(getResultBlankHint(secondResult)).toEqual(FORM_BLANK.hint);
  });
});

describe("validateQuizCount", () => {
  it("prioritizes empty, decimal, non-digit, and out-of-range errors", () => {
    expect(validateQuizCount("")).toEqual({
      ok: false,
      error: "Enter how many questions you want (2 to 15).",
    });
    expect(validateQuizCount("   ")).toEqual({
      ok: false,
      error: "Enter how many questions you want (2 to 15).",
    });
    expect(validateQuizCount("1.5")).toEqual({
      ok: false,
      error: "Enter a whole number of questions, like 5.",
    });
    expect(validateQuizCount(".5")).toEqual({
      ok: false,
      error: "Enter a whole number of questions, like 5.",
    });
    expect(validateQuizCount("1.")).toEqual({
      ok: false,
      error: "Enter a whole number of questions, like 5.",
    });
    expect(validateQuizCount("-2")).toEqual({
      ok: false,
      error: "Enter a whole number using digits only, like 5.",
    });
    expect(validateQuizCount("abc")).toEqual({
      ok: false,
      error: "Enter a whole number using digits only, like 5.",
    });
    expect(validateQuizCount("1e2")).toEqual({
      ok: false,
      error: "Enter a whole number using digits only, like 5.",
    });
    expect(validateQuizCount("1")).toEqual({
      ok: false,
      error: "Choose between 2 and 15 questions.",
    });
    expect(validateQuizCount("16")).toEqual({
      ok: false,
      error: "Choose between 2 and 15 questions.",
    });
  });

  it("accepts valid whole-number counts within bounds", () => {
    expect(validateQuizCount("2")).toEqual({ ok: true, count: 2 });
    expect(validateQuizCount(" 15 ")).toEqual({ ok: true, count: 15 });
  });
});

describe("formatQuizApiError", () => {
  it("maps HTTP statuses and network failures without exposing technical details", () => {
    expect(formatQuizApiError({ status: 404 }, "startQuiz")).toBe(
      "No questions match those filters. Try selecting more topics or a different level.",
    );
    expect(formatQuizApiError({ status: 422 }, "startQuiz")).toBe(
      "No questions match those filters. Try selecting more topics or a different level.",
    );
    expect(formatQuizApiError({ status: 400 }, "startQuiz")).toBe(
      "Couldn't start the quiz with those settings. Review your selections and try again.",
    );
    expect(formatQuizApiError({ status: 503 }, "meta")).toBe(
      "Quiz options are still loading on the server. Please try again in a moment.",
    );
    expect(formatQuizApiError({ status: 503 }, "startQuiz")).toBe(
      "The quiz service is temporarily unavailable. Please try again in a moment.",
    );
    expect(formatQuizApiError({ status: 500 }, "meta")).toBe(
      "Couldn't load quiz options. Please try again.",
    );
    expect(formatQuizApiError({ status: 500 }, "startQuiz")).toBe(
      "Couldn't start the quiz right now. Please try again.",
    );
    expect(formatQuizApiError(new TypeError("Failed to fetch"), "meta")).toBe(
      "Couldn't load quiz options. Check your connection and try again.",
    );
    expect(formatQuizApiError(new TypeError("Failed to fetch"), "startQuiz")).toBe(
      "Couldn't reach the quiz service. Check your connection and try again.",
    );
  });
});

describe("resolveRubySegments", () => {
  it.each([
    {
      name: "okurigana verb",
      input: {
        text: "寝た",
        reading: "ねた",
        segments: [{ text: "寝", ruby: "ね" }, { text: "た" }],
      },
      expected: [{ text: "寝", ruby: "ね" }, { text: "た" }],
    },
    {
      name: "compound i-adjective",
      input: {
        text: "面白くない",
        reading: "おもしろくない",
        segments: [{ text: "面白", ruby: "おもしろ" }, { text: "くない" }],
      },
      expected: [{ text: "面白", ruby: "おもしろ" }, { text: "くない" }],
    },
    {
      name: "kana prefix",
      input: {
        text: "お風呂",
        reading: "おふろ",
        segments: [{ text: "お" }, { text: "風呂", ruby: "ふろ" }],
      },
      expected: [{ text: "お" }, { text: "風呂", ruby: "ふろ" }],
    },
    {
      name: "mixed kanji-kana-kanji compound",
      input: {
        text: "食べ物",
        reading: "たべもの",
        segments: [
          { text: "食", ruby: "た" },
          { text: "べ" },
          { text: "物", ruby: "もの" },
        ],
      },
      expected: [
        { text: "食", ruby: "た" },
        { text: "べ" },
        { text: "物", ruby: "もの" },
      ],
    },
    {
      name: "pure kana",
      input: {
        text: "じゃありません",
        reading: "じゃありません",
        segments: [{ text: "じゃありません" }],
      },
      expected: [{ text: "じゃありません" }],
    },
    {
      name: "legacy backend with omitted segments",
      input: {
        text: "寝る",
        reading: "ねる",
      },
      expected: [{ text: "寝る", ruby: "ねる" }],
    },
    {
      name: "empty segments array falls back to flat reading",
      input: {
        text: "寝る",
        reading: "ねる",
        segments: [],
      },
      expected: [{ text: "寝る", ruby: "ねる" }],
    },
    {
      name: "mismatched concatenation falls back to flat reading",
      input: {
        text: "寝た",
        reading: "ねた",
        segments: [{ text: "食", ruby: "た" }, { text: "べた" }],
      },
      expected: [{ text: "寝た", ruby: "ねた" }],
    },
    {
      name: "ruby-less alignment-failure segments with distinct reading fall back",
      input: {
        text: "特殊語",
        reading: "とくしゅご",
        segments: [{ text: "特殊語" }],
      },
      expected: [{ text: "特殊語", ruby: "とくしゅご" }],
    },
    {
      name: "whitespace-only ruby is stripped and falls back when reading differs",
      input: {
        text: "寝た",
        reading: "ねた",
        segments: [{ text: "寝", ruby: "   " }, { text: "た" }],
      },
      expected: [{ text: "寝た", ruby: "ねた" }],
    },
    {
      name: "whitespace-only reading produces plain text",
      input: {
        text: "寝た",
        reading: "   ",
      },
      expected: [{ text: "寝た" }],
    },
    {
      name: "empty text returns empty array",
      input: {
        text: "",
        reading: "ねた",
      },
      expected: [],
    },
  ])("$name", ({ input, expected }) => {
    expect(resolveRubySegments(input)).toEqual(expected);
  });
});

describe("ruby lookup helpers", () => {
  const segmentedBlank: Blank = {
    id: "b1",
    type: "form",
    answer: "面白かった",
    answer_kana: "おもしろかった",
    answer_segments: [{ text: "面白", ruby: "おもしろ" }, { text: "かった" }],
    choices: [
      {
        surface: "面白かった",
        reading: "おもしろかった",
        segments: [{ text: "面白", ruby: "おもしろ" }, { text: "かった" }],
      },
      {
        surface: "面白くない",
        reading: "おもしろくない",
        segments: [{ text: "面白", ruby: "おもしろ" }, { text: "くない" }],
      },
    ],
    hint: {
      dictionary_form: "面白い",
      dictionary_reading: "おもしろい",
      dictionary_segments: [{ text: "面白", ruby: "おもしろ" }, { text: "い" }],
      target_label: "past affirmative",
    },
  };

  it("resolves blank answer, choice, filled text, and hint segments", () => {
    expect(getBlankAnswerRubySegments(segmentedBlank)).toEqual([
      { text: "面白", ruby: "おもしろ" },
      { text: "かった" },
    ]);
    const distractor = segmentedBlank.choices?.[1];
    if (!distractor) {
      throw new Error("Expected distractor choice");
    }
    expect(getChoiceRubySegments(distractor)).toEqual([
      { text: "面白", ruby: "おもしろ" },
      { text: "くない" },
    ]);
    expect(getFilledBlankRubySegments(segmentedBlank, "面白かった")).toEqual([
      { text: "面白", ruby: "おもしろ" },
      { text: "かった" },
    ]);
    expect(getFilledBlankRubySegments(segmentedBlank, "面白くない")).toEqual([
      { text: "面白", ruby: "おもしろ" },
      { text: "くない" },
    ]);
    expect(getFilledBlankRubySegments(segmentedBlank, "自由入力")).toEqual([
      { text: "自由入力" },
    ]);
    if (!segmentedBlank.hint) {
      throw new Error("Expected hint");
    }
    expect(getBlankHintRubySegments(segmentedBlank.hint)).toEqual([
      { text: "面白", ruby: "おもしろ" },
      { text: "い" },
    ]);
  });
});
