import type { Segment } from "@luckybenkyou/api-client";
import { segmentsToPlainText } from "@luckybenkyou/quiz-core";
import { Text, View, useColorScheme } from "react-native";
import { getThemeColors } from "../theme/colors";

export interface BlankFill {
  readonly text: string;
  readonly state: "correct" | "incorrect" | "neutral";
}

type FuriganaToken =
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
      readonly state: "empty" | "correct" | "incorrect" | "neutral";
    };

interface BuildFuriganaTokensOptions {
  readonly showFurigana?: boolean;
  readonly filledBlanks?: Readonly<Record<string, BlankFill>>;
  readonly splitPlainText?: boolean;
}

/**
 * Resolves the display text and visual state for a blank segment.
 */
export function resolveBlankDisplay(
  segment: Segment,
  filledBlanks?: Readonly<Record<string, BlankFill>>,
): {
  readonly text: string;
  readonly state: "empty" | "correct" | "incorrect" | "neutral";
} {
  if (segment.blank_id && filledBlanks && segment.blank_id in filledBlanks) {
    const fill = filledBlanks[segment.blank_id];
    if (fill) {
      return { text: fill.text, state: fill.state };
    }
  }
  return {
    text: segment.text || "____",
    state: "empty",
  };
}

/**
 * Converts OpenAPI sentence `Segment[]` into layout tokens for native
 * ruby-over-kanji rendering, optional furigana suppression, and character-level
 * wrapping of plain kana runs.
 */
export function buildFuriganaTokens(
  segments: readonly Segment[],
  options?: BuildFuriganaTokensOptions,
): FuriganaToken[] {
  const showFurigana = options?.showFurigana ?? true;
  const filledBlanks = options?.filledBlanks;
  const splitPlainText = options?.splitPlainText ?? true;

  const tokens: FuriganaToken[] = [];

  segments.forEach((segment, segmentIndex) => {
    if (segment.blank_id) {
      const resolved = resolveBlankDisplay(segment, filledBlanks);
      tokens.push({
        kind: "blank",
        key: `blank-${segment.blank_id}-${segmentIndex}`,
        blankId: segment.blank_id,
        text: resolved.text,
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

    if (splitPlainText) {
      const chars = Array.from(segment.text);
      chars.forEach((char, charIndex) => {
        tokens.push({
          kind: "text",
          key: `char-${segmentIndex}-${charIndex}-${char}`,
          text: char,
        });
      });
      return;
    }

    tokens.push({
      kind: "text",
      key: `text-${segmentIndex}-${segment.text}`,
      text: segment.text,
    });
  });

  return tokens;
}

/**
 * Produces a screen-reader-friendly string for a segmented Japanese sentence.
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

interface FuriganaSentenceProps {
  readonly segments: readonly Segment[];
  readonly filledBlanks?: Readonly<Record<string, BlankFill>>;
  readonly showFurigana?: boolean;
  readonly fontSize?: number;
}

const RUBY_ROW_HEIGHT = 15;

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
    splitPlainText: true,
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
      {tokens.map((token) => {
        if (token.kind === "blank") {
          const blankPalette =
            token.state === "correct"
              ? {
                  bg: colors.successSubtle,
                  border: colors.success,
                  fg: colors.success,
                }
              : token.state === "incorrect"
                ? {
                    bg: colors.errorSubtle,
                    border: colors.error,
                    fg: colors.error,
                  }
                : token.state === "neutral"
                  ? {
                      bg: colors.primarySubtle,
                      border: colors.primary,
                      fg: colors.primary,
                    }
                  : {
                      bg: colors.secondarySurface,
                      border: colors.border,
                      fg: colors.secondaryText,
                    };

          return (
            <View
              key={token.key}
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

        if (token.kind === "ruby") {
          return (
            <View
              key={token.key}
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
        }

        return (
          <View
            key={token.key}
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
      })}
    </View>
  );
}
