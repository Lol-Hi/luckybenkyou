import {
  getResultBlankHint,
  type QuizSummary as QuizSummaryData,
} from "@luckybenkyou/quiz-core";
import { useEffect, useRef } from "react";
import { FuriganaSentence } from "./FuriganaSentence.js";

/** Props for {@link QuizSummary}. */
interface QuizSummaryProps {
  /** Aggregated score, accuracy, and item-by-item results for the completed quiz. */
  readonly summary: QuizSummaryData;
  /** Callback invoked when the learner chooses to start a new quiz. */
  readonly onNewQuiz: () => void;
}

/**
 * End-of-quiz summary view showing overall score, accuracy percentage,
 * and a per-item review list with expected answers and grammar targets.
 *
 * @param props - Component props.
 */
export function QuizSummary({ summary, onNewQuiz }: QuizSummaryProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className="card">
      <h1 ref={headingRef} tabIndex={-1}>
        Quiz complete
      </h1>

      <div className="summary-stats" aria-label="Quiz score summary">
        <div className="stat-tile">
          <span className="stat-tile__label">Score</span>
          <strong className="stat-tile__value">
            {summary.correct} / {summary.total}
          </strong>
        </div>
        <div className="stat-tile">
          <span className="stat-tile__label">Accuracy</span>
          <strong className="stat-tile__value">{summary.accuracyPercent}%</strong>
        </div>
      </div>

      <h2>Answer review</h2>
      <ol className="review-list">
        {summary.results.map((result, index) => {
          const blankHint = getResultBlankHint(result);

          return (
            <li
              key={`${result.formId}-${index}`}
              className={`review-item ${
                result.isCorrect ? "review-item--correct" : "review-item--incorrect"
              }`}
            >
              <div className="review-item__header">
                <span className="review-item__index">Question {index + 1}</span>
                <span
                  className={`status-pill ${
                    result.isCorrect
                      ? "status-pill--correct"
                      : "status-pill--incorrect"
                  }`}
                >
                  {result.isCorrect ? "✓ Correct" : "✕ Incorrect"}
                </span>
              </div>

              <FuriganaSentence
                segments={result.item.segments}
                filledBlanks={{
                  [result.blankId]: {
                    text: result.expectedAnswer,
                    state: result.isCorrect ? "correct" : "neutral",
                  },
                }}
              />

              <dl className="review-meta">
                <div>
                  <dt>Your answer</dt>
                  <dd lang="ja">{result.userAnswer}</dd>
                </div>
                <div>
                  <dt>Correct answer</dt>
                  <dd lang="ja">
                    {result.expectedAnswer}
                    {result.expectedKana !== result.expectedAnswer
                      ? ` (${result.expectedKana})`
                      : ""}
                  </dd>
                </div>
                {blankHint && (
                  <div>
                    <dt>Target</dt>
                    <dd>
                      <span lang="ja">{blankHint.dictionary_form}</span> →{" "}
                      {blankHint.target_label}
                    </dd>
                  </div>
                )}
              </dl>
            </li>
          );
        })}
      </ol>

      <div className="form-actions">
        <button type="button" className="btn btn--primary" onClick={onNewQuiz}>
          New quiz
        </button>
      </div>
    </section>
  );
}
