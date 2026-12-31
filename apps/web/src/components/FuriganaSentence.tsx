import type { RubySegment, Segment } from "@luckybenkyou/api-client";
import { resolveRubySegments } from "@luckybenkyou/quiz-core";
import {
  SKETCH_SEEDS,
  generateSketchUnderline,
  hashSeed,
  resolveQuestionBlankPreset,
  type SketchQuestionBlankState,
} from "@luckybenkyou/sketch-kit";
import { useMemo } from "react";
import { RubyText } from "./RubyText.js";
import { SketchSvgBox } from "./sketch/SketchSvgBox.js";
import { useElementSize } from "./sketch/useElementSize.js";

/** Rendered text, optional reading, and visual state for an inline blank. */
export interface SketchBlankFill {
  /** Surface text displayed inside the blank slot. */
  readonly text: string;
  /** Optional kana reading rendered as furigana fallback when `segments` is absent. */
  readonly reading?: string;
  /** Optional kanji-aligned segments rendered as furigana when `showFurigana` is enabled. */
  readonly segments?: readonly RubySegment[];
  /** Visual blank state (`empty`, `filled`, `correct`, or `wrong`). */
  readonly state: SketchQuestionBlankState;
}

/** Props for {@link FuriganaSentence}. */
interface FuriganaSentenceProps {
  /** Ordered sentence segments to render with optional ruby annotations and blanks. */
  readonly segments: readonly Segment[];
  /** Optional map of `blank_id` to filled answer text and visual state. */
  readonly filledBlanks?: Readonly<Record<string, SketchBlankFill>>;
  /** Whether `<ruby><rt>` furigana readings are displayed; defaults to `true`. */
  readonly showFurigana?: boolean;
  /** Optional CSS modifier class appended to the root sentence paragraph. */
  readonly className?: string;
}

interface InlineSketchBlankProps {
  readonly blankId: string;
  readonly fill?: SketchBlankFill;
  readonly showFurigana: boolean;
}

function InlineSketchBlank({
  blankId,
  fill,
  showFurigana,
}: InlineSketchBlankProps) {
  const { ref, size } = useElementSize<HTMLSpanElement>();
  const state: SketchQuestionBlankState = fill ? fill.state : "empty";
  const preset = resolveQuestionBlankPreset(state);

  const underlinePaths = useMemo(
    () =>
      generateSketchUnderline({
        width: size.width,
        y: Math.max(0, size.height - 3),
        count: 1,
        stroke: preset.underlineColor,
        strokeWidth: 2,
        seed: hashSeed(`${SKETCH_SEEDS.questionBlank}-${blankId}`),
      }),
    [size.width, size.height, preset.underlineColor, blankId],
  );

  if (!fill) {
    return (
      <span
        ref={ref}
        className="sketch-blank sketch-blank--empty"
        aria-label="blank"
      >
        {"\u00A0"}
        <SketchSvgBox
          width={size.width}
          height={size.height}
          paths={underlinePaths}
        />
      </span>
    );
  }

  const runs = resolveRubySegments({
    text: fill.text,
    reading: fill.reading,
    segments: fill.segments,
  });

  return (
    <span
      ref={ref}
      className={`sketch-blank sketch-blank--${state}`}
      style={{ color: preset.textColor }}
    >
      <RubyText
        segments={runs}
        showFurigana={showFurigana}
        rubyColor={preset.furiganaColor}
      />
      <SketchSvgBox
        width={size.width}
        height={size.height}
        paths={underlinePaths}
      />
    </span>
  );
}

/**
 * Renders a Japanese sentence from structured segments, displaying `<ruby>`
 * furigana annotations when enabled and inline sketchy-underlined blanks.
 *
 * @param props - Component props.
 */
export function FuriganaSentence({
  segments,
  filledBlanks,
  showFurigana = true,
  className,
}: FuriganaSentenceProps) {
  return (
    <p className={className ? `sentence ${className}` : "sentence"} lang="ja">
      {segments.map((segment, index) => {
        if (segment.blank_id) {
          return (
            <InlineSketchBlank
              key={`${segment.blank_id}-${index}`}
              blankId={segment.blank_id}
              fill={filledBlanks?.[segment.blank_id]}
              showFurigana={showFurigana}
            />
          );
        }

        if (segment.ruby && showFurigana) {
          return (
            <ruby key={`${segment.text}-${index}`}>
              {segment.text}
              <rp>(</rp>
              <rt>{segment.ruby}</rt>
              <rp>)</rp>
            </ruby>
          );
        }

        return <span key={`${segment.text}-${index}`}>{segment.text}</span>;
      })}
    </p>
  );
}
