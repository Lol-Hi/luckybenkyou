import type {
  CreateQuizRequest,
  ProblemDetails,
  Quiz,
  QuizItem,
  QuizType,
} from "@luckybenkyou/api-client";
import { MAX_QUIZ_COUNT, MIN_QUIZ_COUNT } from "@luckybenkyou/quiz-core";
import { http, HttpResponse } from "msw";
import {
  MOCK_CATALOG,
  MOCK_DATASET_VERSION,
  MOCK_HEALTH,
  MOCK_META,
  MOCK_QUIZ,
} from "./data.js";

const DEFAULT_MOCK_COUNT = 2;
const DEFAULT_MOCK_SEED = 42;

function problemResponse(status: number, problem: ProblemDetails) {
  return HttpResponse.json(problem, {
    status,
    headers: {
      "Content-Type": "application/problem+json",
    },
  });
}

function isQuizMode(value: unknown): value is Quiz["mode"] {
  return value === "multiple_choice" || value === "typed";
}

function isQuizType(value: unknown): value is QuizType {
  return value === "particle" || value === "form";
}

function parseCreateQuizBody(raw: unknown): Partial<CreateQuizRequest> | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }

  const parsed: {
    count?: number;
    mode?: Quiz["mode"];
    topics?: string[];
    quiz_types?: QuizType[];
    seed?: number;
  } = {};

  if ("count" in raw && typeof raw.count === "number") {
    parsed.count = raw.count;
  }
  if ("mode" in raw && isQuizMode(raw.mode)) {
    parsed.mode = raw.mode;
  }
  if ("topics" in raw && Array.isArray(raw.topics)) {
    parsed.topics = raw.topics.filter(
      (topic): topic is string => typeof topic === "string",
    );
  }
  if ("quiz_types" in raw && Array.isArray(raw.quiz_types)) {
    parsed.quiz_types = raw.quiz_types.filter(isQuizType);
  }
  if ("seed" in raw && typeof raw.seed === "number") {
    parsed.seed = raw.seed;
  }

  return parsed;
}

function adaptItemForMode(
  item: QuizItem,
  mode: Quiz["mode"],
  index: number,
  filteredLength: number,
): QuizItem {
  if (mode === "multiple_choice" && index < filteredLength) {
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
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return problemResponse(400, {
        type: "https://luckybenkyou.local/problems/invalid-request",
        title: "Invalid JSON body",
        status: 400,
        detail: "Request body must be valid JSON.",
      });
    }

    const body = parseCreateQuizBody(rawBody);
    if (!body) {
      return problemResponse(400, {
        type: "https://luckybenkyou.local/problems/invalid-request",
        title: "Invalid request body",
        status: 400,
        detail: "Request body must be a JSON object.",
      });
    }

    const count = body.count ?? DEFAULT_MOCK_COUNT;
    const mode = body.mode ?? "multiple_choice";

    if (
      !Number.isInteger(count) ||
      count < MIN_QUIZ_COUNT ||
      count > MAX_QUIZ_COUNT
    ) {
      return problemResponse(400, {
        type: "https://luckybenkyou.local/problems/invalid-request",
        title: "Invalid request parameters",
        status: 400,
        detail: `count must be an integer between ${MIN_QUIZ_COUNT} and ${MAX_QUIZ_COUNT}.`,
      });
    }

    const allowedTopics = body.topics;
    const allowedTypes = body.quiz_types;
    const filtered = MOCK_CATALOG.filter((entry) => {
      if (
        allowedTopics &&
        allowedTopics.length > 0 &&
        !allowedTopics.includes(entry.topic)
      ) {
        return false;
      }
      if (
        allowedTypes &&
        allowedTypes.length > 0 &&
        !entry.item.blanks.some((blank) => allowedTypes.includes(blank.type))
      ) {
        return false;
      }
      return true;
    }).map((entry) => entry.item);

    if (filtered.length === 0) {
      return problemResponse(404, {
        type: "https://luckybenkyou.local/problems/not-found",
        title: "No matching grammar forms found",
        status: 404,
        detail: "No matching grammar forms found for the requested filters.",
      });
    }

    const items: QuizItem[] = [];
    for (let index = 0; index < count; index += 1) {
      const baseItem = filtered[index % filtered.length];
      if (!baseItem) {
        return problemResponse(500, {
          type: "https://luckybenkyou.local/problems/internal-error",
          title: "Mock quiz generation failed",
          status: 500,
          detail: "Unable to select a mock quiz item.",
        });
      }
      items.push(adaptItemForMode(baseItem, mode, index, filtered.length));
    }

    const seed = body.seed ?? DEFAULT_MOCK_SEED;
    const quiz: Quiz = {
      id:
        seed === DEFAULT_MOCK_SEED &&
        mode === "multiple_choice" &&
        count === DEFAULT_MOCK_COUNT &&
        !allowedTopics?.length &&
        !allowedTypes?.length
          ? MOCK_QUIZ.id
          : `quiz_${seed}_${MOCK_DATASET_VERSION}`,
      dataset_version: MOCK_DATASET_VERSION,
      mode,
      items,
    };

    return HttpResponse.json(quiz);
  }),
];
