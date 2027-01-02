import type {
  HealthResponse,
  MetaResponse,
  Quiz,
  QuizItem,
} from "@luckybenkyou/api-client";

export const MOCK_DATASET_VERSION = "2026-12-01T03:00:00Z_a1b2c3d";

export const MOCK_HEALTH: HealthResponse = {
  status: "ok",
  dataset_version: MOCK_DATASET_VERSION,
};

export const MOCK_META: MetaResponse = {
  dataset_version: MOCK_DATASET_VERSION,
  levels: ["N5"],
  topics: ["copula", "particles", "transitive-verbs", "adjectives", "advice"],
  quiz_types: ["particle", "form"],
  quiz_modes: ["multiple_choice", "typed"],
};

interface MockCatalogEntry {
  readonly topic: string;
  readonly item: QuizItem;
}

export const MOCK_CATALOG: readonly MockCatalogEntry[] = [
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

const MOCK_QUIZ_ITEMS: readonly QuizItem[] = MOCK_CATALOG.map(
  (entry) => entry.item,
);

export const MOCK_QUIZ: Quiz = {
  id: `quiz_42_${MOCK_DATASET_VERSION}`,
  dataset_version: MOCK_DATASET_VERSION,
  mode: "multiple_choice",
  items: MOCK_QUIZ_ITEMS.slice(0, 2),
};
