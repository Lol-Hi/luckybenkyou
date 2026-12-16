import type { Segment } from "@luckybenkyou/api-client";

export interface BlankFill {
  readonly text: string;
  readonly state: "correct" | "incorrect" | "neutral";
}

interface FuriganaSentenceProps {
  readonly segments: readonly Segment[];
  readonly filledBlanks?: Readonly<Record<string, BlankFill>>;
  readonly className?: string;
}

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
