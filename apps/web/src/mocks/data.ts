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

export const MOCK_QUIZ_ITEMS: readonly QuizItem[] = [
  {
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
        choices: [
          { surface: "を", reading: "を" },
          { surface: "が", reading: "が" },
          { surface: "に", reading: "に" },
          { surface: "で", reading: "で" },
        ],
      },
    ],
  },
  {
    form_id: "v-hou-ga-ii#v1=ta|ii=pred.nonpast.aff.polite",
    seed: 42002,
    segments: [{ text: "____", blank_id: "b1" }, { text: "ほうがいいです" }],
    blanks: [
      {
        id: "b1",
        type: "form",
        answer: "寝た",
        answer_kana: "ねた",
        choices: [
          { surface: "寝た", reading: "ねた" },
          { surface: "寝る", reading: "ねる" },
          { surface: "寝ない", reading: "ねない" },
          { surface: "寝て", reading: "ねて" },
        ],
        hint: {
          dictionary_form: "寝る",
          dictionary_reading: "ねる",
          target_label: "た-form",
        },
      },
    ],
  },
];

export const MOCK_QUIZ: Quiz = {
  id: `quiz_42_${MOCK_DATASET_VERSION}`,
  dataset_version: MOCK_DATASET_VERSION,
  mode: "multiple_choice",
  items: [...MOCK_QUIZ_ITEMS],
};
