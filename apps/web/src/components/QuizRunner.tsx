import type { Choice } from "@luckybenkyou/api-client";
import {
  getActiveChoices,
  getCurrentQuizItem,
  getLastReviewedResult,
  type QuizSessionState,
  type QuizSessionStatus,
} from "@luckybenkyou/quiz-core";
import {
  SKETCH_SEEDS,
  generateSketchUnderline,
  hashSeed,
  resolveQuestionOptionPreset,
  type SketchQuestionOptionState,
} from "@luckybenkyou/sketch-kit";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  FuriganaSentence,
  type SketchBlankFill,
} from "./FuriganaSentence.js";
import { SketchButton } from "./sketch/SketchButton.js";
import { SketchIconButton } from "./sketch/SketchIconButton.js";
import { SketchProgressBar } from "./sketch/SketchProgressBar.js";
import { SketchStamp } from "./sketch/SketchStamp.js";
import { SketchSvgBox } from "./sketch/SketchSvgBox.js";
import { useElementSize } from "./sketch/useElementSize.js";

/** Props for {@link QuizRunner}. */
interface QuizRunnerProps {
  /** Active quiz session state (`answering` or `reviewed`). */
  readonly session: QuizSessionState;
  /** Whether furigana `<ruby>` readings are displayed across the question. */
  readonly showFurigana: boolean;
  /** Callback invoked when the learner clicks the back button to return to setup. */
  readonly onBack: () => void;
  /** Callback invoked when the learner checks an answer for a blank. */
  readonly onSubmitAnswer: (answer: string, blankId?: string) => void;
  /** Callback invoked to advance to the next question or summary view. */
  readonly onNextQuestion: () => void;
}

interface QuestionOptionProps {
  readonly choice: Choice;
  readonly showFurigana: boolean;
  readonly status: QuizSessionStatus;
  readonly isSelected: boolean;
  readonly isCorrectChoice: boolean;
  readonly didAnswerCorrectly: boolean;
  readonly onSelect: (surface: string) => void;
}

function resolveOptionState({
  status,
  isSelected,
  isCorrectChoice,
  didAnswerCorrectly,
  hovered,
}: {
  readonly status: QuizSessionStatus;
  readonly isSelected: boolean;
  readonly isCorrectChoice: boolean;
  readonly didAnswerCorrectly: boolean;
  readonly hovered: boolean;
}): SketchQuestionOptionState {
  if (status === "reviewed") {
    if (isSelected && isCorrectChoice) {
      return "correct";
    }
    if (isSelected && !isCorrectChoice) {
      return "wrong";
    }
    if (!didAnswerCorrectly && isCorrectChoice) {
      return "correctHighlighted";
    }
    return "idle";
  }

  if (isSelected) {
    return "selected";
  }
  if (hovered) {
    return "hover";
  }
  return "idle";
}

function QuestionOption({
  choice,
  showFurigana,
  status,
  isSelected,
  isCorrectChoice,
  didAnswerCorrectly,
  onSelect,
}: QuestionOptionProps) {
  const { ref, size } = useElementSize<HTMLButtonElement>();
  const [hovered, setHovered] = useState(false);

  const optionState = resolveOptionState({
    status,
    isSelected,
    isCorrectChoice,
    didAnswerCorrectly,
    hovered,
  });
  const preset = resolveQuestionOptionPreset(optionState);

  const underlinePaths = useMemo(() => {
    if (preset.underlineCount === 0 || size.width <= 0 || size.height <= 0) {
      return [];
    }
    return generateSketchUnderline({
      width: size.width,
      y: Math.max(0, size.height - 4),
      count: preset.underlineCount,
      stroke: preset.underlineColor,
      strokeWidth: 2,
      seed: hashSeed(`${SKETCH_SEEDS.questionOption}-${choice.surface}`),
    });
  }, [
    preset.underlineCount,
    preset.underlineColor,
    size.width,
    size.height,
    choice.surface,
  ]);

  const hasDistinctReading =
    showFurigana && choice.reading !== choice.surface;

  return (
    <button
      ref={ref}
      type="button"
      lang="ja"
      className="choice-option"
      style={{ color: preset.textColor }}
      disabled={status !== "answering"}
      aria-pressed={isSelected}
      onClick={() => onSelect(choice.surface)}
      onMouseEnter={() => {
        if (status === "answering") {
          setHovered(true);
        }
      }}
      onMouseLeave={() => setHovered(false)}
    >
      <SketchSvgBox
        width={size.width}
        height={size.height}
        paths={underlinePaths}
      />
      {hasDistinctReading ? (
        <ruby>
          {choice.surface}
          <rp>(</rp>
          <rt style={{ color: preset.furiganaColor }}>{choice.reading}</rt>
          <rp>)</rp>
        </ruby>
      ) : (
        <span>{choice.surface}</span>
      )}
      {status === "reviewed" && isCorrectChoice && (
        <span className="visually-hidden"> (Correct answer)</span>
      )}
      {status === "reviewed" && isSelected && !isCorrectChoice && (
        <span className="visually-hidden"> (Your choice, incorrect)</span>
      )}
    </button>
  );
}

/**
 * Hand-drawn ruled-notebook multiple-choice question runner featuring a top
 * back button and progress bar, 2-line sentence preview, grammar hint,
 * `正解!` / `ミス` review stamp, and borderless underlined choices.
 *
 * @param props - Component props.
 */
export function QuizRunner({
  session,
  showFurigana,
  onBack,
  onSubmitAnswer,
  onNextQuestion,
}: QuizRunnerProps) {
  const [selectedSurface, setSelectedSurface] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);

  const item = getCurrentQuizItem(session);
  const total = session.quiz.items.length;
  const questionNumber = session.currentIndex + 1;

  useEffect(() => {
    setSelectedSurface(null);
    headingRef.current?.focus();
  }, [session.currentIndex]);

  useEffect(() => {
    if (session.status === "reviewed") {
      nextButtonRef.current?.focus();
    }
  }, [session.status]);

  if (!item) {
    return null;
  }

  const blank = item.blanks[0];
  if (!blank) {
    return null;
  }

  const blankId = blank.id;
  const lastResult = getLastReviewedResult(session);
  const choices = getActiveChoices("multiple_choice", blank) ?? [];

  const selectedChoiceObj = choices.find(
    (choice) => choice.surface === selectedSurface,
  );

  let filledBlanks: Readonly<Record<string, SketchBlankFill>> | undefined;
  if (lastResult) {
    const reviewedText = lastResult.isCorrect
      ? blank.answer
      : lastResult.userAnswer;
    const reviewedReading = lastResult.isCorrect
      ? blank.answer_kana
      : choices.find((choice) => choice.surface === lastResult.userAnswer)
          ?.reading;
    filledBlanks = {
      [blankId]: {
        text: reviewedText,
        reading: reviewedReading,
        state: lastResult.isCorrect ? "correct" : "wrong",
      },
    };
  } else if (selectedSurface) {
    filledBlanks = {
      [blankId]: {
        text: selectedSurface,
        reading: selectedChoiceObj?.reading,
        state: "filled",
      },
    };
  }

  function handleCheck() {
    if (session.status !== "answering" || !selectedSurface) {
      return;
    }
    onSubmitAnswer(selectedSurface, blankId);
  }

  function handleNext() {
    setSelectedSurface(null);
    onNextQuestion();
  }

  return (
    <section className="runner-screen">
      <div className="runner-topbar">
        <SketchIconButton
          kind="back"
          ariaLabel="Back to quiz setup"
          onClick={onBack}
        />
        <SketchProgressBar
          current={
            session.status === "reviewed" ? questionNumber : session.currentIndex
          }
          total={total}
          ariaLabel={`Question ${questionNumber} of ${total}`}
        />
      </div>

      <h1 ref={headingRef} tabIndex={-1} className="runner-count">
        Question {questionNumber} of {total}
      </h1>

      <div className="runner-prompt">
        <FuriganaSentence
          segments={item.segments}
          filledBlanks={filledBlanks}
          showFurigana={showFurigana}
          className="sentence--prompt"
        />

        {lastResult && (
          <div role="status" aria-live="polite" className="runner-stamp-slot">
            <SketchStamp
              correct={lastResult.isCorrect}
              ariaLabel={
                lastResult.isCorrect
                  ? `Correct! ${lastResult.expectedAnswer}`
                  : `Incorrect. Correct answer: ${lastResult.expectedAnswer}`
              }
            />
          </div>
        )}
      </div>

      {blank.hint && (
        <div className="runner-hint-row">
          <p className="runner-hint" aria-label="Grammar hint">
            Hint:{" "}
            <span lang="ja">
              {showFurigana ? (
                <ruby>
                  {blank.hint.dictionary_form}
                  <rp>(</rp>
                  <rt>{blank.hint.dictionary_reading}</rt>
                  <rp>)</rp>
                </ruby>
              ) : (
                blank.hint.dictionary_form
              )}
            </span>{" "}
            <span aria-hidden="true">→</span>{" "}
            <span>{blank.hint.target_label}</span>
          </p>
        </div>
      )}

      <div className="choices-section">
        <p className="choices-prompt">Pick the correct option</p>
        <div className="choices-list" role="group" aria-label="Pick the correct option">
          {choices.map((choice) => {
            const isSelected = lastResult
              ? lastResult.userAnswer === choice.surface
              : selectedSurface === choice.surface;
            const isCorrectChoice = choice.surface === blank.answer;

            return (
              <QuestionOption
                key={choice.surface}
                choice={choice}
                showFurigana={showFurigana}
                status={session.status}
                isSelected={isSelected}
                isCorrectChoice={isCorrectChoice}
                didAnswerCorrectly={lastResult?.isCorrect ?? false}
                onSelect={setSelectedSurface}
              />
            );
          })}
        </div>
      </div>

      <div className="runner-actions">
        {session.status === "answering" ? (
          <SketchButton
            variant="primary"
            disabled={!selectedSurface}
            onClick={handleCheck}
          >
            Check
          </SketchButton>
        ) : (
          <SketchButton
            variant="secondary"
            buttonRef={nextButtonRef}
            onClick={handleNext}
          >
            {questionNumber === total ? "View Summary" : "Next Question"}
          </SketchButton>
        )}
      </div>
    </section>
  );
}
