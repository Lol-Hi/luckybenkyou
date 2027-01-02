import type { RubySegment as RubySegmentData } from "@luckybenkyou/api-client";
import { RubySegment } from "./RubySegment.js";

/** Props for {@link RubyText}. */
interface RubyTextProps {
  /** Ordered kanji and kana display runs to render. */
  readonly segments: readonly RubySegmentData[];
  /** Whether `<ruby><rt>` furigana annotations are shown; defaults to `true`. */
  readonly showFurigana?: boolean;
  /** Optional inline color override applied to `<rt>` annotations. */
  readonly rubyColor?: string;
}

/**
 * Renders pre-split kanji/kana runs inside a single inline `<span>` so adjacent
 * `<ruby>` and okurigana runs share one inline formatting context even inside
 * `inline-flex` containers.
 *
 * @param props - Component props.
 */
export function RubyText({
  segments,
  showFurigana = true,
  rubyColor,
}: RubyTextProps) {
  if (!showFurigana) {
    return <span>{segments.map((segment) => segment.text).join("")}</span>;
  }

  return (
    <span>
      {segments.map((segment, index) => (
        <RubySegment
          key={`${segment.text}-${index}`}
          segment={segment}
          showFurigana={showFurigana}
          rubyColor={rubyColor}
        />
      ))}
    </span>
  );
}
