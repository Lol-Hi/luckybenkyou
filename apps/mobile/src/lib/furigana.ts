import type { RubySegment, Segment } from "@luckybenkyou/api-client";
import { segmentsToPlainText, type BlankFill } from "@luckybenkyou/quiz-core";

/**
 * Visual state applied to a sentence blank token during answering and review.
 */
export type BlankDisplayState = "empty" | "correct" | "incorrect" | "neutral";

/**
 * Extended blank fill payload carrying an optional kana reading and ruby segments
 * for annotations above filled blanks.
 */
export interface FuriganaBlankFill extends BlankFill {
  /** Optional flat kana reading used as fallback when `segments` is absent. */
  readonly reading?: string;
  /** Optional ruby segments placing readings above kanji only. */
  readonly segments?: readonly RubySegment[];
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
      readonly segments?: readonly RubySegment[];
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
  readonly segments?: readonly RubySegment[];
  readonly state: BlankDisplayState;
} {
  if (segment.blank_id && filledBlanks && segment.blank_id in filledBlanks) {
    const fill = filledBlanks[segment.blank_id];
    if (fill) {
      return fill.segments !== undefined
        ? {
            text: fill.text,
            reading: fill.reading,
            segments: fill.segments,
            state: fill.state,
          }
        : { text: fill.text, reading: fill.reading, state: fill.state };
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
        ...(resolved.segments !== undefined
          ? { segments: resolved.segments }
          : {}),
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

/** Single renderable run inside native `RubyText`. */
interface RubyDisplayRun {
  /** Stable React key for this run. */
  readonly key: string;
  /** Base surface characters for this run. */
  readonly text: string;
  /** Optional furigana reading displayed above `text`. */
  readonly ruby?: string;
}

/** Layout payload computed for multi-run native furigana rendering. */
interface RubyDisplayLayout {
  /** Ordered base-text and optional ruby runs. */
  readonly runs: readonly RubyDisplayRun[];
  /** True when `showFurigana` is enabled and at least one run has a ruby reading. */
  readonly hasRuby: boolean;
  /** Concatenated plain surface string for accessibility labels. */
  readonly accessibilityLabel: string;
}

/**
 * Converts ruby segments into normalized display runs for native Flexbox layout,
 * stripping ruby readings when `showFurigana` is disabled and computing whether
 * any run requires a top ruby row.
 *
 * @param segments - Ordered ruby segments to display.
 * @param showFurigana - Whether furigana readings are visible (defaults to `true`).
 * @returns Normalized runs, ruby presence flag, and plain accessibility label.
 */
export function buildRubyDisplayLayout(
  segments: readonly RubySegment[],
  showFurigana = true,
): RubyDisplayLayout {
  const runs: RubyDisplayRun[] = [];
  let hasRuby = false;

  segments.forEach((segment, index) => {
    if (segment.text.length === 0) {
      return;
    }
    const trimmedRuby = showFurigana ? (segment.ruby?.trim() ?? "") : "";
    if (trimmedRuby.length > 0) {
      hasRuby = true;
      runs.push({
        key: `run-${index}-${segment.text}`,
        text: segment.text,
        ruby: trimmedRuby,
      });
      return;
    }
    runs.push({
      key: `run-${index}-${segment.text}`,
      text: segment.text,
    });
  });

  return {
    runs,
    hasRuby,
    accessibilityLabel: runs.map((run) => run.text).join(""),
  };
}
