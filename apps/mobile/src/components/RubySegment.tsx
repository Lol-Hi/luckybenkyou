import { SKETCH_TYPOGRAPHY } from "@luckybenkyou/sketch-kit";
import { Text, View } from "react-native";

/** Props for {@link RubySegment}. */
interface RubySegmentProps {
  /** Base Japanese characters rendered on the bottom row. */
  readonly text: string;
  /** Optional furigana reading rendered above `text`. */
  readonly ruby?: string;
  /** Whether to reserve the top ruby row height for baseline alignment. */
  readonly reserveRubyRow: boolean;
  /** Base font size in points. */
  readonly fontSize: number;
  /** Base line height in points. */
  readonly lineHeight: number;
  /** Ruby font size in points. */
  readonly rubyFontSize: number;
  /** Ruby line height in points. */
  readonly rubyLineHeight: number;
  /** Reserved height of the top ruby row in points. */
  readonly rubyRowHeight: number;
  /** Text color for the base characters. */
  readonly textColor: string;
  /** Text color for the ruby reading. */
  readonly rubyColor: string;
  /** Optional horizontal margin around the column. */
  readonly marginHorizontal?: number;
}

/**
 * Renders a single vertical column containing an optional top ruby reading (or
 * matching spacer) above base Japanese text so kanji and okurigana share one baseline.
 *
 * @param props - Component props.
 * @returns Vertical ruby-over-text column.
 */
export function RubySegment({
  text,
  ruby,
  reserveRubyRow,
  fontSize,
  lineHeight,
  rubyFontSize,
  rubyLineHeight,
  rubyRowHeight,
  textColor,
  rubyColor,
  marginHorizontal = 0,
}: RubySegmentProps) {
  return (
    <View
      style={{
        alignItems: "center",
        justifyContent: "flex-end",
        marginHorizontal,
      }}
    >
      {reserveRubyRow && (
        <View
          style={{
            height: rubyRowHeight,
            justifyContent: "flex-end",
            alignItems: "center",
          }}
        >
          {ruby ? (
            <Text
              style={{
                fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                fontSize: rubyFontSize,
                lineHeight: rubyLineHeight,
                color: rubyColor,
                textAlign: "center",
              }}
            >
              {ruby}
            </Text>
          ) : null}
        </View>
      )}
      <Text
        style={{
          fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
          fontSize,
          lineHeight,
          color: textColor,
        }}
      >
        {text}
      </Text>
    </View>
  );
}
