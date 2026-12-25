import type { Segment } from "@luckybenkyou/api-client";
import { segmentsToPlainText, type BlankFill } from "@luckybenkyou/quiz-core";

/**
 * Visual state applied to a sentence blank token during answering and review.
 */
export type BlankDisplayState = "empty" | "correct" | "incorrect" | "neutral";

/**
 * Extended blank fill payload carrying an optional kana reading for ruby
 * annotations above filled blanks.
 */
export interface FuriganaBlankFill extends BlankFill {
  readonly reading?: string;
}

/**
 * Renderable token produced from a sentence segment for native ruby layout.
 */
export type FuriganaToken =
  | {
      readonly kind: "ruby";
      readonly key: string;
      readonly text: string;
      readonly ruby: string;
    }
  | {
      readonly kind: "text";
      readonly key: string;
      readonly text: string;
    }
  | {
      readonly kind: "blank";
      readonly key: string;
      readonly blankId: string;
      readonly text: string;
      readonly reading?: string;
      readonly state: BlankDisplayState;
    };

/**
 * Options controlling furigana visibility and filled-blank substitution.
 */
interface BuildFuriganaTokensOptions {
  /** Whether ruby readings are shown above kanji segments (defaults to `true`). */
  readonly showFurigana?: boolean;
  /** Map of blank IDs to user or expected fills to display inline. */
  readonly filledBlanks?: Readonly<Record<string, FuriganaBlankFill>>;
}

/**
 * Resolves the display text and visual state for a blank segment.
 *
 * @param segment - Sentence segment containing an optional `blank_id` and fallback text.
 * @param filledBlanks - Map of blank IDs to submitted or reviewed fills.
 * @returns Display text, optional reading, and state (`"empty"` with `"____"` fallback when unfilled).
 */
export function resolveBlankDisplay(
  segment: Segment,
  filledBlanks?: Readonly<Record<string, FuriganaBlankFill>>,
): {
  readonly text: string;
  readonly reading?: string;
  readonly state: BlankDisplayState;
} {
  if (segment.blank_id && filledBlanks && segment.blank_id in filledBlanks) {
    const fill = filledBlanks[segment.blank_id];
    if (fill) {
      return { text: fill.text, reading: fill.reading, state: fill.state };
    }
  }
  return {
    text: segment.text || "____",
    state: "empty",
  };
}

/**
 * Converts OpenAPI sentence segments into layout tokens for native
 * ruby-over-kanji rendering, optional furigana suppression, and character-level
 * wrapping of plain kana runs.
 *
 * @param segments - Ordered sentence segments from a quiz item.
 * @param options - Optional furigana visibility and blank fill overrides.
 * @returns Flat token list ready for `FuriganaSentence` rendering.
 */
export function buildFuriganaTokens(
  segments: readonly Segment[],
  options?: BuildFuriganaTokensOptions,
): FuriganaToken[] {
  const showFurigana = options?.showFurigana ?? true;
  const filledBlanks = options?.filledBlanks;

  const tokens: FuriganaToken[] = [];

  segments.forEach((segment, segmentIndex) => {
    if (segment.blank_id) {
      const resolved = resolveBlankDisplay(segment, filledBlanks);
      tokens.push({
        kind: "blank",
        key: `blank-${segment.blank_id}-${segmentIndex}`,
        blankId: segment.blank_id,
        text: resolved.text,
        reading: resolved.reading,
        state: resolved.state,
      });
      return;
    }

    if (showFurigana && segment.ruby && segment.ruby.trim().length > 0) {
      tokens.push({
        kind: "ruby",
        key: `ruby-${segmentIndex}-${segment.text}`,
        text: segment.text,
        ruby: segment.ruby,
      });
      return;
    }

    const chars = Array.from(segment.text);
    chars.forEach((char, charIndex) => {
      tokens.push({
        kind: "text",
        key: `char-${segmentIndex}-${charIndex}-${char}`,
        text: char,
      });
    });
  });

  return tokens;
}

/**
 * Produces a screen-reader-friendly string for a segmented Japanese sentence,
 * substituting filled blank text or `"blank"` for unfilled blanks.
 *
 * @param segments - Ordered sentence segments from a quiz item.
 * @param filledBlanks - Map of blank IDs to submitted or reviewed fills.
 * @returns Plain-text sentence suitable for accessibility labels.
 */
export function formatFuriganaAccessibilityLabel(
  segments: readonly Segment[],
  filledBlanks?: Readonly<Record<string, BlankFill>>,
): string {
  const blankStrings: Record<string, string> = {};
  for (const segment of segments) {
    if (!segment.blank_id) {
      continue;
    }
    const fill = filledBlanks?.[segment.blank_id];
    blankStrings[segment.blank_id] = fill ? fill.text : "blank";
  }
  return segmentsToPlainText(segments, blankStrings);
}
