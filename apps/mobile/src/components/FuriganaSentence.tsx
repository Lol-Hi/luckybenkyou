import type { Segment } from "@luckybenkyou/api-client";
import type { BlankFill } from "@luckybenkyou/quiz-core";
import { Text, View, useColorScheme } from "react-native";
import {
  buildFuriganaTokens,
  formatFuriganaAccessibilityLabel,
  type BlankDisplayState,
  type FuriganaToken,
} from "../lib/furigana";
import { getThemeColors, type ThemeColors } from "../theme/colors";

/**
 * Props for `FuriganaSentence`.
 */
interface FuriganaSentenceProps {
  /** Ordered sentence segments from the quiz item. */
  readonly segments: readonly Segment[];
  /** Optional map of blank IDs to user or expected fills for inline display. */
  readonly filledBlanks?: Readonly<Record<string, BlankFill>>;
  /** Whether ruby readings are rendered above kanji segments (defaults to `true`). */
  readonly showFurigana?: boolean;
  /** Base font size in points for sentence text (defaults to `22`). */
  readonly fontSize?: number;
}

interface BlankPalette {
  readonly bg: string;
  readonly border: string;
  readonly fg: string;
}

const RUBY_ROW_HEIGHT = 15;

/**
 * Maps a blank's display state to its background, border, and foreground theme colors.
 *
 * @param state - Visual state of the blank (`"empty"`, `"correct"`, `"incorrect"`, or `"neutral"`).
 * @param colors - Active theme color palette.
 * @returns Resolved color tuple for the blank pill.
 */
function getBlankPalette(
  state: BlankDisplayState,
  colors: ThemeColors,
): BlankPalette {
  switch (state) {
    case "correct":
      return {
        bg: colors.successSubtle,
        border: colors.success,
        fg: colors.success,
      };
    case "incorrect":
      return {
        bg: colors.errorSubtle,
        border: colors.error,
        fg: colors.error,
      };
    case "neutral":
      return {
        bg: colors.primarySubtle,
        border: colors.primary,
        fg: colors.primary,
      };
    case "empty":
      return {
        bg: colors.secondarySurface,
        border: colors.border,
        fg: colors.secondaryText,
      };
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

interface TokenViewProps {
  readonly token: FuriganaToken;
  readonly showFurigana: boolean;
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly colors: ThemeColors;
}

/**
 * Renders a single `FuriganaToken` (ruby-annotated kanji, plain character, or blank pill)
 * with consistent vertical baseline alignment.
 *
 * @param props - Token payload, layout sizing, furigana visibility, and theme colors.
 * @returns Aligned token view element.
 */
function FuriganaTokenView({
  token,
  showFurigana,
  fontSize,
  lineHeight,
  colors,
}: TokenViewProps) {
  switch (token.kind) {
    case "blank": {
      const blankPalette = getBlankPalette(token.state, colors);
      return (
        <View
          style={{
            alignItems: "center",
            justifyContent: "flex-end",
            marginHorizontal: 3,
          }}
        >
          {showFurigana && <View style={{ height: RUBY_ROW_HEIGHT }} />}
          <View
            style={{
              minHeight: lineHeight,
              paddingHorizontal: 10,
              justifyContent: "center",
              alignItems: "center",
              borderRadius: 8,
              borderCurve: "continuous",
              borderWidth: 1.5,
              borderStyle: token.state === "empty" ? "dashed" : "solid",
              borderColor: blankPalette.border,
              backgroundColor: blankPalette.bg,
            }}
          >
            <Text
              style={{
                fontSize: Math.max(16, fontSize - 2),
                lineHeight: Math.max(22, lineHeight - 4),
                fontWeight: "600",
                color: blankPalette.fg,
              }}
            >
              {token.text}
            </Text>
          </View>
        </View>
      );
    }

    case "ruby":
      return (
        <View
          style={{
            alignItems: "center",
            justifyContent: "flex-end",
            marginHorizontal: 1,
          }}
        >
          <View
            style={{
              height: RUBY_ROW_HEIGHT,
              justifyContent: "flex-end",
              alignItems: "center",
            }}
          >
            <Text
              style={{
                fontSize: 11,
                lineHeight: 14,
                color: colors.rubyText,
                textAlign: "center",
              }}
            >
              {token.ruby}
            </Text>
          </View>
          <Text
            style={{
              fontSize,
              lineHeight,
              color: colors.text,
              fontWeight: "500",
            }}
          >
            {token.text}
          </Text>
        </View>
      );

    case "text":
      return (
        <View
          style={{
            alignItems: "center",
            justifyContent: "flex-end",
          }}
        >
          {showFurigana && <View style={{ height: RUBY_ROW_HEIGHT }} />}
          <Text
            style={{
              fontSize,
              lineHeight,
              color: colors.text,
              fontWeight: "500",
            }}
          >
            {token.text}
          </Text>
        </View>
      );

    default: {
      const exhaustive: never = token;
      return exhaustive;
    }
  }
}

/**
 * Renders a Japanese quiz sentence with optional ruby-over-kanji furigana,
 * character-level line wrapping, inline blank pills, and screen-reader labels.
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
  const colorScheme = useColorScheme();
  const colors = getThemeColors(colorScheme);

  const tokens = buildFuriganaTokens(segments, {
    showFurigana,
    filledBlanks,
  });

  const accessibilityLabel = formatFuriganaAccessibilityLabel(
    segments,
    filledBlanks,
  );

  const lineHeight = Math.round(fontSize * 1.28);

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
          colors={colors}
        />
      ))}
    </View>
  );
}
