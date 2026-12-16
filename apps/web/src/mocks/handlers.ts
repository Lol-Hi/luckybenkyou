import type {
  CreateQuizRequest,
  ProblemDetails,
  Quiz,
  QuizItem,
} from "@luckybenkyou/api-client";
import { http, HttpResponse } from "msw";
import {
  MOCK_DATASET_VERSION,
  MOCK_HEALTH,
  MOCK_META,
  MOCK_QUIZ,
  MOCK_QUIZ_ITEMS,
} from "./data.js";

function problemResponse(status: number, problem: ProblemDetails) {
  return HttpResponse.json(problem, {
    status,
    headers: {
      "Content-Type": "application/problem+json",
    },
  });
}

function adaptItemForMode(item: QuizItem, mode: Quiz["mode"], index: number): QuizItem {
  if (mode === "multiple_choice" && index < MOCK_QUIZ_ITEMS.length) {
    return item;
  }

  return {
    ...item,
    seed: item.seed + index,
    blanks: item.blanks.map((blank) => {
      if (mode === "typed") {
        const { choices: _ignored, ...rest } = blank;
        void _ignored;
        return rest;
      }
      return blank;
    }),
  };
}

export const handlers = [
  http.get(/\/v1\/health$/, () => HttpResponse.json(MOCK_HEALTH)),

  http.get(/\/v1\/meta$/, () => HttpResponse.json(MOCK_META)),

  http.post(/\/v1\/quizzes$/, async ({ request }) => {
    const body = (await request.json()) as Partial<CreateQuizRequest>;
    const count = body.count ?? 2;
    const mode = body.mode ?? "multiple_choice";

    if (!Number.isInteger(count) || count < 1 || count > 20) {
      return problemResponse(400, {
        type: "https://luckybenkyou.local/problems/invalid-request",
        title: "Invalid request parameters",
        status: 400,
        detail: "count must be an integer between 1 and 20.",
      });
    }

    const allowedTypes = body.quiz_types;
    const filtered =
      allowedTypes && allowedTypes.length > 0
        ? MOCK_QUIZ_ITEMS.filter((item) =>
            item.blanks.some((blank) => allowedTypes.includes(blank.type)),
          )
        : [...MOCK_QUIZ_ITEMS];

    if (filtered.length === 0) {
      return problemResponse(404, {
        type: "https://luckybenkyou.local/problems/not-found",
        title: "No matching grammar forms found",
        status: 404,
        detail: "No matching grammar forms found for the requested filters.",
      });
    }

    const items: QuizItem[] = Array.from({ length: count }, (_, index) => {
      const baseItem = filtered[index % filtered.length]!;
      return adaptItemForMode(baseItem, mode, index);
    });

    const quiz: Quiz = {
      id:
        body.seed === 42 && mode === "multiple_choice" && count === 2 && !allowedTypes?.length
          ? MOCK_QUIZ.id
          : `quiz_${body.seed ?? 42}_${MOCK_DATASET_VERSION}`,
      dataset_version: MOCK_DATASET_VERSION,
      mode,
      items,
    };

    return HttpResponse.json(quiz);
  }),
];
