import type { RubySegment } from "@luckybenkyou/api-client";
import { Fragment } from "react";

/** Props for {@link RubyText}. */
interface RubyTextProps {
  /** Ordered kanji and kana display runs to render. */
  readonly segments: readonly RubySegment[];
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
      {segments.map((segment, index) => {
        if (segment.ruby) {
          return (
            <ruby key={`${segment.text}-${index}`}>
              {segment.text}
              <rp>(</rp>
              <rt style={rubyColor ? { color: rubyColor } : undefined}>
                {segment.ruby}
              </rt>
              <rp>)</rp>
            </ruby>
          );
        }

        return (
          <Fragment key={`${segment.text}-${index}`}>{segment.text}</Fragment>
        );
      })}
    </span>
  );
}
