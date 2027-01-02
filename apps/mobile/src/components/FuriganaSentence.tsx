import type { Segment } from "@luckybenkyou/api-client";
import { resolveRubySegments } from "@luckybenkyou/quiz-core";
import {
  SKETCH_COLORS,
  generateSketchUnderline,
  hashSeed,
  resolveQuestionBlankPreset,
  type SketchQuestionBlankState,
} from "@luckybenkyou/sketch-kit";
import { useState } from "react";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import {
  buildFuriganaTokens,
  formatFuriganaAccessibilityLabel,
  type BlankDisplayState,
  type FuriganaBlankFill,
  type FuriganaToken,
} from "../lib/furigana";
import { RubySegment } from "./RubySegment";
import {
  DEFAULT_RUBY_FONT_SIZE,
  DEFAULT_RUBY_LINE_HEIGHT,
  DEFAULT_RUBY_ROW_HEIGHT,
  RubyText,
} from "./RubyText";

/** Props for `FuriganaSentence`. */
interface FuriganaSentenceProps {
  /** Ordered sentence segments from the quiz item. */
  readonly segments: readonly Segment[];
  /** Optional map of blank IDs to user or expected fills for inline display. */
  readonly filledBlanks?: Readonly<Record<string, FuriganaBlankFill>>;
  /** Whether ruby readings are rendered above kanji segments (defaults to `true`). */
  readonly showFurigana?: boolean;
  /** Base font size in points for sentence text (defaults to `22`). */
  readonly fontSize?: number;
}

function toSketchBlankState(state: BlankDisplayState): SketchQuestionBlankState {
  switch (state) {
    case "empty":
      return "empty";
    case "neutral":
      return "filled";
    case "correct":
      return "correct";
    case "incorrect":
      return "wrong";
  }
}

interface InlineBlankTokenProps {
  readonly token: Extract<FuriganaToken, { kind: "blank" }>;
  readonly showFurigana: boolean;
  readonly fontSize: number;
  readonly lineHeight: number;
}

function InlineBlankToken({
  token,
  showFurigana,
  fontSize,
  lineHeight,
}: InlineBlankTokenProps) {
  const [blankWidth, setBlankWidth] = useState(0);
  const blankState = toSketchBlankState(token.state);
  const preset = resolveQuestionBlankPreset(blankState);
  const isEmpty = blankState === "empty";

  const underlinePaths =
    blankWidth > 0
      ? generateSketchUnderline({
          width: blankWidth,
          y: 2,
          count: 1,
          stroke: preset.underlineColor,
          strokeWidth: 2,
          seed: hashSeed(token.key),
        })
      : [];

  const resolvedSegments = isEmpty
    ? [{ text: "　　" }]
    : resolveRubySegments({
        text: token.text,
        reading: token.reading,
        segments: token.segments,
      });

  return (
    <View
      style={{
        alignItems: "center",
        justifyContent: "flex-end",
        marginHorizontal: 4,
      }}
    >
      <View
        onLayout={(event) => {
          const nextWidth = Math.round(event.nativeEvent.layout.width);
          setBlankWidth((prev) => (prev === nextWidth ? prev : nextWidth));
        }}
        style={{
          minWidth: 54,
          minHeight: lineHeight,
          paddingHorizontal: 8,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <RubyText
          segments={resolvedSegments}
          showFurigana={showFurigana}
          alwaysReserveRubyRow={showFurigana}
          wrap={false}
          fontSize={fontSize}
          lineHeight={lineHeight}
          textColor={isEmpty ? SKETCH_COLORS.transparent : preset.textColor}
          rubyColor={
            isEmpty ? SKETCH_COLORS.transparent : preset.furiganaColor
          }
        />

        {blankWidth > 0 && (
          <Svg
            pointerEvents="none"
            width={blankWidth + 6}
            height={8}
            viewBox={`-3 -1 ${blankWidth + 6} 8`}
            style={{ position: "absolute", bottom: -2, left: -3 }}
          >
            {underlinePaths.map((path, index) => (
              <Path
                key={index}
                d={path.d}
                stroke={path.stroke}
                strokeWidth={path.strokeWidth}
                fill={path.fill}
                strokeLinecap={path.strokeLinecap ?? "round"}
                strokeLinejoin={path.strokeLinejoin ?? "round"}
              />
            ))}
          </Svg>
        )}
      </View>
    </View>
  );
}

interface TokenViewProps {
  readonly token: FuriganaToken;
  readonly showFurigana: boolean;
  readonly fontSize: number;
  readonly lineHeight: number;
}

function FuriganaTokenView({
  token,
  showFurigana,
  fontSize,
  lineHeight,
}: TokenViewProps) {
  switch (token.kind) {
    case "blank":
      return (
        <InlineBlankToken
          token={token}
          showFurigana={showFurigana}
          fontSize={fontSize}
          lineHeight={lineHeight}
        />
      );

    case "ruby":
      return (
        <RubySegment
          text={token.ruby ? token.text : token.text}
          ruby={token.ruby}
          reserveRubyRow
          fontSize={fontSize}
          lineHeight={lineHeight}
          rubyFontSize={DEFAULT_RUBY_FONT_SIZE}
          rubyLineHeight={DEFAULT_RUBY_LINE_HEIGHT}
          rubyRowHeight={DEFAULT_RUBY_ROW_HEIGHT}
          textColor={SKETCH_COLORS.ink}
          rubyColor={SKETCH_COLORS.furiganaBlue}
          marginHorizontal={1}
        />
      );

    case "text":
      return (
        <RubySegment
          text={token.text}
          reserveRubyRow={showFurigana}
          fontSize={fontSize}
          lineHeight={lineHeight}
          rubyFontSize={DEFAULT_RUBY_FONT_SIZE}
          rubyLineHeight={DEFAULT_RUBY_LINE_HEIGHT}
          rubyRowHeight={DEFAULT_RUBY_ROW_HEIGHT}
          textColor={SKETCH_COLORS.ink}
          rubyColor={SKETCH_COLORS.furiganaBlue}
        />
      );
  }
}

/**
 * Renders a Japanese quiz sentence with optional `#4dabf7` ruby-over-kanji
 * furigana, character-level line wrapping, inline sketchy-underlined blanks,
 * `Excalifont` typography, and screen-reader labels.
 *
 * @param props - Sentence segments, optional blank fills, furigana toggle, and font size.
 * @returns Accessible wrapping sentence container.
 */
export function FuriganaSentence({
  segments,
  filledBlanks,
  showFurigana = true,
  fontSize = 22,
}: FuriganaSentenceProps) {
  const tokens = buildFuriganaTokens(segments, {
    showFurigana,
    filledBlanks,
  });

  const accessibilityLabel = formatFuriganaAccessibilityLabel(
    segments,
    filledBlanks,
  );

  const lineHeight = Math.round(fontSize * 1.27);

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "flex-end",
        rowGap: 6,
      }}
    >
      {tokens.map((token) => (
        <FuriganaTokenView
          key={token.key}
          token={token}
          showFurigana={showFurigana}
          fontSize={fontSize}
          lineHeight={lineHeight}
        />
      ))}
    </View>
  );
}
