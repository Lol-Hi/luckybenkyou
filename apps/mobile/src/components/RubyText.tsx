import type { RubySegment as RubySegmentData } from "@luckybenkyou/api-client";
import { SKETCH_COLORS } from "@luckybenkyou/sketch-kit";
import { View } from "react-native";
import { buildRubyDisplayLayout } from "../lib/furigana";
import { RubySegment } from "./RubySegment";

/** Default height in points reserved for the ruby row above base sentence text. */
export const DEFAULT_RUBY_ROW_HEIGHT = 15;
/** Default font size in points for ruby furigana text. */
export const DEFAULT_RUBY_FONT_SIZE = 11;
/** Default line height in points for ruby furigana text. */
export const DEFAULT_RUBY_LINE_HEIGHT = 14;

/** Props for {@link RubyText}. */
interface RubyTextProps {
  /** Ordered ruby segments to render with readings only above kanji. */
  readonly segments: readonly RubySegmentData[];
  /** Whether furigana readings are visible (defaults to `true`). */
  readonly showFurigana?: boolean;
  /** Reserve the top ruby row even when no segment has a ruby reading. */
  readonly alwaysReserveRubyRow?: boolean;
  /** Base font size in points (defaults to `22`). */
  readonly fontSize?: number;
  /** Base line height in points (defaults to `Math.round(fontSize * 1.27)`). */
  readonly lineHeight?: number;
  /** Ruby font size in points (defaults to {@link DEFAULT_RUBY_FONT_SIZE}). */
  readonly rubyFontSize?: number;
  /** Ruby line height in points (defaults to {@link DEFAULT_RUBY_LINE_HEIGHT}). */
  readonly rubyLineHeight?: number;
  /** Reserved ruby row height in points (defaults to {@link DEFAULT_RUBY_ROW_HEIGHT}). */
  readonly rubyRowHeight?: number;
  /** Text color for base characters (defaults to ink). */
  readonly textColor?: string;
  /** Text color for ruby readings (defaults to furigana blue). */
  readonly rubyColor?: string;
  /** Whether runs may wrap onto multiple lines (defaults to `true`). */
  readonly wrap?: boolean;
}

/**
 * Renders multi-run Japanese text as a wrapping row of {@link RubySegment}
 * columns, reserving a uniform ruby row across all segments whenever any segment
 * carries a reading so kanji and okurigana share one baseline.
 *
 * @param props - Component props.
 * @returns Wrapping row of aligned ruby and plain text columns.
 */
export function RubyText({
  segments,
  showFurigana = true,
  alwaysReserveRubyRow = false,
  fontSize = 22,
  lineHeight = Math.round(fontSize * 1.27),
  rubyFontSize = DEFAULT_RUBY_FONT_SIZE,
  rubyLineHeight = DEFAULT_RUBY_LINE_HEIGHT,
  rubyRowHeight = DEFAULT_RUBY_ROW_HEIGHT,
  textColor = SKETCH_COLORS.ink,
  rubyColor = SKETCH_COLORS.furiganaBlue,
  wrap = true,
}: RubyTextProps) {
  const layout = buildRubyDisplayLayout(segments, showFurigana);
  const reserveRubyRow = alwaysReserveRubyRow || layout.hasRuby;

  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: wrap ? "wrap" : "nowrap",
        alignItems: "flex-end",
      }}
    >
      {layout.runs.map((run) => (
        <RubySegment
          key={run.key}
          text={run.text}
          ruby={run.ruby}
          reserveRubyRow={reserveRubyRow}
          fontSize={fontSize}
          lineHeight={lineHeight}
          rubyFontSize={rubyFontSize}
          rubyLineHeight={rubyLineHeight}
          rubyRowHeight={rubyRowHeight}
          textColor={textColor}
          rubyColor={rubyColor}
        />
      ))}
    </View>
  );
}
