import { QuizApiError } from "@luckybenkyou/api-client";
import {
  checkAnswer,
  createQuizSession,
  getQuizSummary,
  nextQuestion,
  submitAnswer,
} from "@luckybenkyou/quiz-core";
import { describe, expect, it } from "vitest";
import { createMockQuiz, getMockMeta } from "../lib/mockApi";

function expectDefined<T>(value: T | undefined, label: string): T {
  if (value === undefined) {
    throw new Error(`Expected ${label} to be defined`);
  }
  return value;
}

describe("mockApi and quiz-core integration", () => {
  it("returns valid N5 metadata matching the OpenAPI contract", () => {
    const meta = getMockMeta();
    expect(meta.levels).toContain("N5");
    expect(meta.quiz_types).toEqual(["particle", "form"]);
    expect(meta.quiz_modes).toEqual(["multiple_choice", "typed"]);
    expect(meta.topics.length).toBeGreaterThan(0);
  });

  it("filters mock quizzes by quiz_types, mode, and count", () => {
    const particleQuiz = createMockQuiz({
      level: "N5",
      quiz_types: ["particle"],
      mode: "multiple_choice",
      count: 3,
      seed: 10,
    });

    expect(particleQuiz.mode).toBe("multiple_choice");
    expect(particleQuiz.items).toHaveLength(3);
    for (const item of particleQuiz.items) {
      expect(item.blanks[0]?.type).toBe("particle");
      expect(item.blanks[0]?.choices?.length).toBeGreaterThan(0);
    }

    const typedFormQuiz = createMockQuiz({
      level: "N5",
      quiz_types: ["form"],
      mode: "typed",
      count: 2,
    });

    expect(typedFormQuiz.mode).toBe("typed");
    expect(typedFormQuiz.items).toHaveLength(2);
    for (const item of typedFormQuiz.items) {
      expect(item.blanks[0]?.type).toBe("form");
      expect(item.blanks[0]?.choices).toBeUndefined();
      expect(item.blanks[0]?.hint).toBeDefined();
    }
  });

  it("throws QuizApiError for invalid count or unmatched filters", () => {
    expect(() =>
      createMockQuiz({ level: "N5", mode: "multiple_choice", count: 1 }),
    ).toThrowError(QuizApiError);
    expect(() =>
      createMockQuiz({ level: "N5", mode: "multiple_choice", count: 16 }),
    ).toThrowError(QuizApiError);
    expect(() =>
      createMockQuiz({ level: "N1", mode: "multiple_choice", count: 2 }),
    ).toThrowError(QuizApiError);
    expect(() =>
      createMockQuiz({
        level: "N5",
        topics: ["nonexistent"],
        mode: "multiple_choice",
        count: 2,
      }),
    ).toThrowError(QuizApiError);
  });

  it("integrates with quiz-core checkAnswer and getQuizSummary", () => {
    const quiz = createMockQuiz({
      level: "N5",
      topics: ["particles", "advice"],
      mode: "typed",
      count: 2,
    });

    const firstBlank = expectDefined(
      quiz.items[0]?.blanks[0],
      "quiz.items[0].blanks[0]",
    );
    const secondBlank = expectDefined(
      quiz.items[1]?.blanks[0],
      "quiz.items[1].blanks[0]",
    );

    expect(checkAnswer("  を ", firstBlank)).toBe(true);
    expect(checkAnswer(secondBlank.answer_kana, secondBlank)).toBe(true);

    let session = createQuizSession(quiz);
    session = submitAnswer(session, "を", firstBlank.id);
    session = nextQuestion(session);
    session = submitAnswer(session, "寝る", secondBlank.id);
    session = nextQuestion(session);

    expect(session.status).toBe("completed");
    const summary = getQuizSummary(session);
    expect(summary.total).toBe(2);
    expect(summary.answered).toBe(2);
    expect(summary.correct).toBe(1);
    expect(summary.accuracyPercent).toBe(50);
  });

  it("provides ruby segments matching each surface across all 5 mock items", () => {
    const quiz = createMockQuiz({
      level: "N5",
      mode: "multiple_choice",
      count: 5,
    });

    for (const item of quiz.items) {
      const blank = expectDefined(item.blanks[0], `${item.form_id}.blanks[0]`);
      const answerSegs = expectDefined(
        blank.answer_segments,
        `${item.form_id}.answer_segments`,
      );
      expect(answerSegs.map((s) => s.text).join("")).toBe(blank.answer);

      for (const choice of blank.choices ?? []) {
        const choiceSegs = expectDefined(
          choice.segments,
          `${choice.surface}.segments`,
        );
        expect(choiceSegs.map((s) => s.text).join("")).toBe(choice.surface);
      }

      if (blank.hint) {
        const hintSegs = expectDefined(
          blank.hint.dictionary_segments,
          `${item.form_id}.hint.dictionary_segments`,
        );
        expect(hintSegs.map((s) => s.text).join("")).toBe(
          blank.hint.dictionary_form,
        );
      }
    }

    const adjectiveBlank = expectDefined(
      quiz.items[4]?.blanks[0],
      "adjective blank",
    );
    const omoshirokunai = adjectiveBlank.choices?.find(
      (c) => c.surface === "面白くない",
    );
    expect(omoshirokunai?.segments).toEqual([
      { text: "面白", ruby: "おもしろ" },
      { text: "くない" },
    ]);
  });
});
