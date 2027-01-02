import {
  getBlankAnswerRubySegments,
  getBlankHintRubySegments,
  getFilledBlankRubySegments,
  getResultBlankHint,
  resolveRubySegments,
  type QuizItemResult,
  type QuizSummary as QuizSummaryData,
} from "@luckybenkyou/quiz-core";
import {
  SKETCH_COLORS,
  SKETCH_SEEDS,
  generateSketchRect,
} from "@luckybenkyou/sketch-kit";
import { useEffect, useMemo, useRef, useState } from "react";
import { FuriganaSentence } from "./FuriganaSentence.js";
import { RubyText } from "./RubyText.js";
import { SketchButton } from "./sketch/SketchButton.js";
import { SketchStamp } from "./sketch/SketchStamp.js";
import { SketchSvgBox } from "./sketch/SketchSvgBox.js";
import { useElementSize } from "./sketch/useElementSize.js";

/** Props for {@link QuizSummary}. */
interface QuizSummaryProps {
  /** Aggregated score, accuracy, and item-by-item results for the completed quiz. */
  readonly summary: QuizSummaryData;
  /** Whether furigana `<ruby>` readings are shown in the review card. */
  readonly showFurigana: boolean;
  /** Callback invoked when the learner chooses to start a new quiz. */
  readonly onNewQuiz: () => void;
}

interface SummaryReviewCardProps {
  readonly result: QuizItemResult;
  readonly questionNumber: number;
  readonly total: number;
  readonly showFurigana: boolean;
}

function SummaryReviewCard({
  result,
  questionNumber,
  total,
  showFurigana,
}: SummaryReviewCardProps) {
  const { ref: cardRef, size: cardSize } = useElementSize<HTMLDivElement>();

  const cardPaths = useMemo(() => {
    if (cardSize.width <= 0 || cardSize.height <= 0) {
      return [];
    }

    return generateSketchRect({
      width: cardSize.width,
      height: cardSize.height,
      stroke: result.isCorrect
        ? SKETCH_COLORS.greenStroke
        : SKETCH_COLORS.redStroke,
      fill: result.isCorrect
        ? SKETCH_COLORS.greenSurface
        : SKETCH_COLORS.redSurface,
      fillStyle: "solid",
      rounded: true,
      seed: SKETCH_SEEDS.card,
    });
  }, [result.isCorrect, cardSize.width, cardSize.height]);

  const activeHint = getResultBlankHint(result);
  const activeBlank = result.item.blanks.find((b) => b.id === result.blankId);
  const userAnswerReading = activeBlank?.choices?.find(
    (c) => c.surface === result.userAnswer,
  )?.reading;
  const filledText = result.isCorrect
    ? result.expectedAnswer
    : result.userAnswer;
  const answerSegments = activeBlank
    ? getBlankAnswerRubySegments(activeBlank)
    : resolveRubySegments({
        text: result.expectedAnswer,
        reading: result.expectedKana,
      });

  return (
    <div
      ref={cardRef}
      className={`summary-review-card ${
        result.isCorrect
          ? "summary-review-card--correct"
          : "summary-review-card--wrong"
      }`}
    >
      <SketchSvgBox
        width={cardSize.width}
        height={cardSize.height}
        paths={cardPaths}
      />
      <div className="summary-review-card__content">
        <p className="summary-review-card__title">
          Question {questionNumber} of {total}
        </p>

        <FuriganaSentence
          segments={result.item.segments}
          showFurigana={showFurigana}
          filledBlanks={{
            [result.blankId]: result.isCorrect
              ? {
                  text: result.expectedAnswer,
                  reading: result.expectedKana,
                  segments: answerSegments,
                  state: "correct",
                }
              : {
                  text: result.userAnswer,
                  reading: userAnswerReading,
                  segments: activeBlank
                    ? getFilledBlankRubySegments(activeBlank, filledText)
                    : undefined,
                  state: "wrong",
                },
          }}
        />

        {!result.isCorrect && (
          <p className="summary-review-card__correction" lang="ja">
            Correct answer:{" "}
            <RubyText
              segments={answerSegments}
              showFurigana={showFurigana}
              rubyColor={SKETCH_COLORS.greenFillLight}
            />
          </p>
        )}

        {activeHint && (
          <p className="summary-review-card__hint">
            Target:{" "}
            <span lang="ja">
              <RubyText
                segments={getBlankHintRubySegments(activeHint)}
                showFurigana={showFurigana}
              />
            </span>{" "}
            → {activeHint.target_label}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Hand-drawn end-of-quiz summary view displaying `Your Score: X / N`, a 5-per-row
 * `SketchStamp` grid with hover preview and click-to-pin review cards, and a
 * `New Quiz!` CTA.
 *
 * @param props - Component props.
 */
export function QuizSummary({
  summary,
  showFurigana,
  onNewQuiz,
}: QuizSummaryProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const activeIndex = pinnedIndex ?? hoveredIndex;
  const activeResult =
    activeIndex !== null ? summary.results[activeIndex] : undefined;

  return (
    <section className="summary-screen">
      <div className="summary-score">
        <h1 ref={headingRef} tabIndex={-1} className="summary-score__label">
          Your Score:
        </h1>
        <p className="summary-score__value">
          {summary.correct} / {summary.total}
        </p>
      </div>

      <div className="summary-stamps" role="group" aria-label="Question results">
        {summary.results.map((result, index) => {
          const isPinned = pinnedIndex === index;
          const isActive = activeIndex === index;
          return (
            <SketchStamp
              key={`${result.formId}-${index}`}
              correct={result.isCorrect}
              selected={isActive}
              size={72}
              className={isActive ? "sketch-stamp-btn--selected" : undefined}
              ariaPressed={isPinned}
              ariaLabel={`Question ${index + 1}: ${result.isCorrect ? "Correct" : "Incorrect"}`}
              onMouseEnter={() => setHoveredIndex(index)}
              onMouseLeave={() =>
                setHoveredIndex((prev) => (prev === index ? null : prev))
              }
              onClick={() => setPinnedIndex(index)}
            />
          );
        })}
      </div>

      {!activeResult ? (
        <p className="summary-review-placeholder">
          Hover or click a stamp to review the question!
        </p>
      ) : (
        <SummaryReviewCard
          result={activeResult}
          questionNumber={(activeIndex ?? 0) + 1}
          total={summary.total}
          showFurigana={showFurigana}
        />
      )}

      <div className="summary-actions">
        <SketchButton variant="accent" onClick={onNewQuiz}>
          New Quiz!
        </SketchButton>
      </div>
    </section>
  );
}
