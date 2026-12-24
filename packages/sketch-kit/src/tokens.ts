/**
 * Open Color palette and ruled-notebook surface tokens extracted from the
 * LuckyBenkyou Excalidraw design system.
 */
export const SKETCH_COLORS = {
  paperBg: "#fff9db",
  ruledLine: "#3bc9db",
  ink: "#1e1e1e",
  white: "#ffffff",
  transparent: "transparent",

  greenStroke: "#2f9e44",
  greenFillLight: "#69db7c",
  greenFillSolid: "#40c057",
  greenSurface: "#ebfbee",
  greenStampSelected: "#b2f2bb",
  greenStartStroke: "#099268",
  greenStartFill: "#96f2d7",

  blueStroke: "#1971c2",
  blueFillLight: "#a5d8ff",
  blueFillSolid: "#228be6",
  furiganaBlue: "#4dabf7",

  purpleStroke: "#6741d9",
  purpleTrack: "#7950f2",
  purpleFillMid: "#9775fa",
  purpleFillLight: "#d0bfff",
  purpleSurface: "#f3f0ff",

  redStroke: "#e03131",
  redFillMid: "#ff8787",
  redFillLight: "#ffc9c9",
  redSurface: "#fff5f5",

  disabledStroke: "#ced4da",
  disabledFill: "#ced4da",
  disabledText: "#868e96",
} as const;

/**
 * Typography and ruled-notebook line-pitch tokens shared across web and mobile.
 */
export const SKETCH_TYPOGRAPHY = {
  fontFamilyWeb:
    '"Excalifont", "Hiragino Maru Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif',
  fontFamilyMobile: "Excalifont",
  ruledLinePitchWeb: 32,
  ruledLinePitchMobile: 28,
  questionLineSpan: 2,
} as const;

/**
 * Stroke, roughness, corner rounding, and SVG bleed-padding constants for roughjs.
 */
export const SKETCH_STROKE = {
  defaultRoughness: 2,
  fineRoughness: 1,
  defaultStrokeWidth: 2,
  boldStrokeWidth: 4,
  bleedPadding: 6,
  roundedCornerRatio: 0.25,
  roundedCornerMax: 32,
} as const;

/**
 * Deterministic positive integer seeds for every UI primitive so sketchy
 * borders never jitter across React re-renders.
 */
export const SKETCH_SEEDS = {
  primaryButton: 101,
  secondaryButton: 102,
  startButton: 103,
  accentButton: 104,
  checkbox: 201,
  dropdown: 301,
  dropdownMenu: 302,
  closeButton: 401,
  backButton: 402,
  settingsButton: 403,
  sliderTrack: 501,
  sliderThumb: 502,
  sliderStep: 503,
  switchTrack: 601,
  switchThumb: 602,
  questionBlank: 701,
  questionOption: 702,
  progressBar: 801,
  correctStamp: 901,
  wrongStamp: 902,
  card: 1001,
} as const;

/**
 * Computes a deterministic positive 32-bit integer seed from an arbitrary string key
 * using FNV-1a hashing, ensuring dynamic lists receive stable roughjs seeds.
 *
 * @param key - Stable identifier for the rendered element (for example option ID).
 * @returns Positive integer seed greater than or equal to 1.
 */
export function hashSeed(key: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const unsigned = hash >>> 0;
  return unsigned === 0 ? 1 : unsigned;
}
