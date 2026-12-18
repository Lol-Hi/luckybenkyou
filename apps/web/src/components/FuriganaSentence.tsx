import type { Segment } from "@luckybenkyou/api-client";
import type { BlankFill } from "@luckybenkyou/quiz-core";

/** Props for {@link FuriganaSentence}. */
interface FuriganaSentenceProps {
  /** Ordered sentence segments to render with optional ruby annotations and blanks. */
  readonly segments: readonly Segment[];
  /** Optional map of `blank_id` to filled answer text and correctness state. */
  readonly filledBlanks?: Readonly<Record<string, BlankFill>>;
  /** Optional CSS modifier class appended to the root sentence paragraph. */
  readonly className?: string;
}

/**
 * Renders a Japanese sentence from structured segments, displaying `<ruby>`
 * furigana annotations and either empty or filled blank slots.
 *
 * @param props - Component props.
 */
export function FuriganaSentence({
  segments,
  filledBlanks,
  className,
}: FuriganaSentenceProps) {
  return (
    <p className={className ? `sentence ${className}` : "sentence"} lang="ja">
      {segments.map((segment, index) => {
        if (segment.blank_id) {
          const fill = filledBlanks?.[segment.blank_id];
          if (fill) {
            return (
              <span
                key={`${segment.blank_id}-${index}`}
                className={`blank blank--${fill.state}`}
              >
                {fill.text}
              </span>
            );
          }
          return (
            <span
              key={`${segment.blank_id}-${index}`}
              className="blank blank--empty"
              aria-label="blank"
            >
              {segment.text}
            </span>
          );
        }

        if (segment.ruby) {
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
