import {
  QuizApiError,
  type CreateQuizRequest,
  type MetaResponse,
  type Quiz,
  type QuizItem,
  type QuizMode,
} from "@luckybenkyou/api-client";
import { MAX_QUIZ_COUNT, MIN_QUIZ_COUNT } from "@luckybenkyou/quiz-core";

const MOCK_DATASET_VERSION = "2026-12-01T03:00:00Z_a1b2c3d";
const DEFAULT_MOCK_SEED = 42;

interface MockCatalogEntry {
  readonly topic: string;
  readonly item: QuizItem;
}

const MOCK_CATALOG: readonly MockCatalogEntry[] = [
  {
    topic: "particles",
    item: {
      form_id: "n1-wo-v1#v1=pred.past.aff.polite.active",
      seed: 42001,
      segments: [
        { text: "水", ruby: "みず" },
        { text: "____", blank_id: "b1" },
        { text: "飲", ruby: "の" },
        { text: "みました" },
      ],
      blanks: [
        {
          id: "b1",
          type: "particle",
          answer: "を",
          answer_kana: "を",
          answer_segments: [{ text: "を" }],
          choices: [
            { surface: "を", reading: "を", segments: [{ text: "を" }] },
            { surface: "が", reading: "が", segments: [{ text: "が" }] },
            { surface: "に", reading: "に", segments: [{ text: "に" }] },
            { surface: "で", reading: "で", segments: [{ text: "で" }] },
          ],
        },
      ],
    },
  },
  {
    topic: "advice",
    item: {
      form_id: "v-hou-ga-ii#v1=ta|ii=pred.nonpast.aff.polite",
      seed: 42002,
      segments: [{ text: "____", blank_id: "b1" }, { text: "ほうがいいです" }],
      blanks: [
        {
          id: "b1",
          type: "form",
          answer: "寝た",
          answer_kana: "ねた",
          answer_segments: [{ text: "寝", ruby: "ね" }, { text: "た" }],
          choices: [
            {
              surface: "寝た",
              reading: "ねた",
              segments: [{ text: "寝", ruby: "ね" }, { text: "た" }],
            },
            {
              surface: "寝る",
              reading: "ねる",
              segments: [{ text: "寝", ruby: "ね" }, { text: "る" }],
            },
            {
              surface: "寝ない",
              reading: "ねない",
              segments: [{ text: "寝", ruby: "ね" }, { text: "ない" }],
            },
            {
              surface: "寝て",
              reading: "ねて",
              segments: [{ text: "寝", ruby: "ね" }, { text: "て" }],
            },
          ],
          hint: {
            dictionary_form: "寝る",
            dictionary_reading: "ねる",
            dictionary_segments: [{ text: "寝", ruby: "ね" }, { text: "る" }],
            target_label: "た-form",
          },
        },
      ],
    },
  },
  {
    topic: "copula",
    item: {
      form_id: "n1-wa-n2-desu#copula=pred.nonpast.neg.polite",
      seed: 42003,
      segments: [
        { text: "これ" },
        { text: "は" },
        { text: "本", ruby: "ほん" },
        { text: "____", blank_id: "b1" },
      ],
      blanks: [
        {
          id: "b1",
          type: "form",
          answer: "じゃありません",
          answer_kana: "じゃありません",
          answer_segments: [{ text: "じゃありません" }],
          choices: [
            {
              surface: "じゃありません",
              reading: "じゃありません",
              segments: [{ text: "じゃありません" }],
            },
            { surface: "です", reading: "です", segments: [{ text: "です" }] },
            {
              surface: "でした",
              reading: "でした",
              segments: [{ text: "でした" }],
            },
            { surface: "だ", reading: "だ", segments: [{ text: "だ" }] },
          ],
          hint: {
            dictionary_form: "だ",
            dictionary_reading: "だ",
            dictionary_segments: [{ text: "だ" }],
            target_label: "polite negative",
          },
        },
      ],
    },
  },
  {
    topic: "transitive-verbs",
    item: {
      form_id: "place-de-v1#v1=pred.nonpast.aff.polite.active",
      seed: 42004,
      segments: [
        { text: "図書館", ruby: "としょかん" },
        { text: "____", blank_id: "b1" },
        { text: "勉強", ruby: "べんきょう" },
        { text: "します" },
      ],
      blanks: [
        {
          id: "b1",
          type: "particle",
          answer: "で",
          answer_kana: "で",
          answer_segments: [{ text: "で" }],
          choices: [
            { surface: "で", reading: "で", segments: [{ text: "で" }] },
            { surface: "に", reading: "に", segments: [{ text: "に" }] },
            { surface: "を", reading: "を", segments: [{ text: "を" }] },
            { surface: "へ", reading: "へ", segments: [{ text: "へ" }] },
          ],
        },
      ],
    },
  },
  {
    topic: "adjectives",
    item: {
      form_id: "i-adj-past#adj=pred.past.aff.plain",
      seed: 42005,
      segments: [
        { text: "昨日", ruby: "きのう" },
        { text: "の" },
        { text: "映画", ruby: "えいが" },
        { text: "は" },
        { text: "____", blank_id: "b1" },
        { text: "です" },
      ],
      blanks: [
        {
          id: "b1",
          type: "form",
          answer: "面白かった",
          answer_kana: "おもしろかった",
          answer_segments: [
            { text: "面白", ruby: "おもしろ" },
            { text: "かった" },
          ],
          choices: [
            {
              surface: "面白かった",
              reading: "おもしろかった",
              segments: [
                { text: "面白", ruby: "おもしろ" },
                { text: "かった" },
              ],
            },
            {
              surface: "面白い",
              reading: "おもしろい",
              segments: [{ text: "面白", ruby: "おもしろ" }, { text: "い" }],
            },
            {
              surface: "面白くない",
              reading: "おもしろくない",
              segments: [
                { text: "面白", ruby: "おもしろ" },
                { text: "くない" },
              ],
            },
            {
              surface: "面白くて",
              reading: "おもしろくて",
              segments: [{ text: "面白", ruby: "おもしろ" }, { text: "くて" }],
            },
          ],
          hint: {
            dictionary_form: "面白い",
            dictionary_reading: "おもしろい",
            dictionary_segments: [
              { text: "面白", ruby: "おもしろ" },
              { text: "い" },
            ],
            target_label: "past affirmative",
          },
        },
      ],
    },
  },
];

/**
 * Returns offline demo metadata describing supported levels, topics, types, and modes.
 *
 * @returns Static `MetaResponse` matching the built-in N5 mock catalog.
 */
export function getMockMeta(): MetaResponse {
  return {
    dataset_version: MOCK_DATASET_VERSION,
    levels: ["N5"],
    topics: ["copula", "particles", "transitive-verbs", "adjectives", "advice"],
    quiz_types: ["particle", "form"],
    quiz_modes: ["multiple_choice", "typed"],
  };
}

/**
 * Clones a catalog item with a deterministic per-item seed and strips choices
 * when running in `"typed"` mode.
 *
 * @param item - Source catalog item.
 * @param mode - Active quiz answer mode.
 * @param baseSeed - Quiz-level seed used to derive item seeds.
 * @param index - Zero-based item position in the generated quiz.
 * @returns Mode-adapted `QuizItem` copy.
 */
function adaptItemForMode(
  item: QuizItem,
  mode: QuizMode,
  baseSeed: number,
  index: number,
): QuizItem {
  return {
    ...item,
    seed: baseSeed * 1000 + index + 1,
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

/**
 * Generates an offline demo `Quiz` matching the OpenAPI v1 `CreateQuizRequest`
 * and `Quiz` schemas, cycling through filtered N5 catalog items when `count`
 * exceeds the matching pool size.
 *
 * @param request - Quiz generation parameters (`level`, `topics`, `quiz_types`, `mode`, `count`, `seed`).
 * @returns Generated offline `Quiz` with `request.count` items.
 * @throws `QuizApiError` with status `400` if `count` is not an integer within `[MIN_QUIZ_COUNT, MAX_QUIZ_COUNT]`.
 * @throws `QuizApiError` with status `404` if `level` is not `"N5"` or no catalog items match the requested filters.
 * @throws `QuizApiError` with status `500` if cyclic catalog indexing encounters an unexpected missing entry.
 */
export function createMockQuiz(request: CreateQuizRequest): Quiz {
  const count = request.count;
  const mode: QuizMode = request.mode ?? "multiple_choice";
  const seed = request.seed ?? DEFAULT_MOCK_SEED;

  if (
    !Number.isInteger(count) ||
    count < MIN_QUIZ_COUNT ||
    count > MAX_QUIZ_COUNT
  ) {
    throw new QuizApiError(
      400,
      `count must be an integer between ${MIN_QUIZ_COUNT} and ${MAX_QUIZ_COUNT}.`,
    );
  }

  if (request.level !== "N5") {
    throw new QuizApiError(
      404,
      `No matching grammar forms found for level ${request.level}.`,
    );
  }

  const allowedTypes = request.quiz_types;
  const allowedTopics = request.topics;

  const filtered = MOCK_CATALOG.filter((entry) => {
    const matchesTopic =
      !allowedTopics ||
      allowedTopics.length === 0 ||
      allowedTopics.includes(entry.topic);
    const matchesType =
      !allowedTypes ||
      allowedTypes.length === 0 ||
      entry.item.blanks.some((blank) => allowedTypes.includes(blank.type));
    return matchesTopic && matchesType;
  });

  if (filtered.length === 0) {
    throw new QuizApiError(
      404,
      "No matching grammar forms found for the requested filters.",
    );
  }

  const items: QuizItem[] = Array.from({ length: count }, (_, index) => {
    const entry = filtered[index % filtered.length];
    if (!entry) {
      throw new QuizApiError(500, "Unexpected empty mock catalog entry.");
    }
    return adaptItemForMode(entry.item, mode, seed, index);
  });

  return {
    id: `quiz_${seed}_${MOCK_DATASET_VERSION}`,
    dataset_version: MOCK_DATASET_VERSION,
    mode,
    items,
  };
}
