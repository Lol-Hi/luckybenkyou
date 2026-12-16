import type { Blank, Quiz, Segment } from "@luckybenkyou/api-client";
import { describe, expect, it } from "vitest";
import {
  checkAnswer,
  createQuizSession,
  getCurrentQuizItem,
  getQuizSummary,
  nextQuestion,
  normalizeAnswer,
  segmentsToPlainText,
  segmentsToReading,
  submitAnswer,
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
