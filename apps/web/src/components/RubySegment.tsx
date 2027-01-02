import type { RubySegment as RubySegmentData } from "@luckybenkyou/api-client";

/** Props for {@link RubySegment}. */
interface RubySegmentProps {
  /** Single text run with optional furigana reading above kanji. */
  readonly segment: RubySegmentData;
  /** Whether `<ruby><rt>` furigana annotations are shown; defaults to `true`. */
  readonly showFurigana?: boolean;
  /** Optional inline color override applied to `<rt>` annotations. */
  readonly rubyColor?: string;
}

/**
 * Renders a single Japanese text segment, wrapping it in `<ruby>` when
 * `showFurigana` is enabled and `segment.ruby` is present.
 *
 * @param props - Component props.
 */
export function RubySegment({
  segment,
  showFurigana = true,
  rubyColor,
}: RubySegmentProps) {
  if (showFurigana && segment.ruby) {
    return (
      <ruby>
        {segment.text}
        <rp>(</rp>
        <rt style={rubyColor ? { color: rubyColor } : undefined}>
          {segment.ruby}
        </rt>
        <rp>)</rp>
      </ruby>
    );
  }

  return <>{segment.text}</>;
}
