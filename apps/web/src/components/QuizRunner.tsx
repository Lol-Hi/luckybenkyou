import type { Choice } from "@luckybenkyou/api-client";
import {
  buildReviewedBlankFill,
  getActiveChoices,
  getCurrentQuizItem,
  getLastReviewedResult,
  type QuizItemResult,
  type QuizSessionState,
  type QuizSessionStatus,
} from "@luckybenkyou/quiz-core";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { FuriganaSentence } from "./FuriganaSentence.js";

/** Props for {@link QuizRunner}. */
interface QuizRunnerProps {
  /** Active quiz session state (`answering` or `reviewed`). */
  readonly session: QuizSessionState;
  /** Callback invoked when the learner submits an answer for a blank. */
  readonly onSubmitAnswer: (answer: string, blankId?: string) => void;
  /** Callback invoked to advance to the next question or summary view. */
  readonly onNextQuestion: () => void;
}

/** Parameters used to derive the visual state class for a choice button. */
interface ChoiceStateParams {
  /** Current quiz session status. */
  readonly status: QuizSessionStatus;
  /** Whether this choice matches the blank's canonical answer. */
  readonly isCorrectChoice: boolean;
  /** Whether this choice was selected by the learner. */
  readonly isSelected: boolean;
}

/**
 * Computes the CSS modifier class for a multiple-choice button once the
 * question enters `"reviewed"` status.
 *
 * @param params - Choice evaluation state.
 * @returns CSS modifier class name, or `""` while answering or unselected.
 */
function getChoiceStateClass({
  status,
  isCorrectChoice,
  isSelected,
}: ChoiceStateParams): string {
  if (status !== "reviewed") {
    return "";
  }
  if (isCorrectChoice) {
    return "choice-btn--correct";
  }
  if (isSelected) {
    return "choice-btn--incorrect";
  }
  return "";
}

/** Props for {@link ChoiceList}. */
interface ChoiceListProps {
  /** Selectable answer choices for the current blank. */
  readonly choices: readonly Choice[];
  /** Identifier of the target blank. */
  readonly blankId: string;
  /** Canonical surface answer used to highlight the correct choice on review. */
  readonly correctAnswer: string;
  /** Current quiz session status. */
  readonly status: QuizSessionStatus;
  /** Recorded result for the current question when in `"reviewed"` status. */
  readonly lastResult: QuizItemResult | undefined;
  /** Callback invoked when a choice button is clicked. */
  readonly onSelectChoice: (surface: string, blankId: string) => void;
}

/**
 * Renders the multiple-choice option grid with accessible review states.
 *
 * @param props - Component props.
 */
function ChoiceList({
  choices,
  blankId,
  correctAnswer,
  status,
  lastResult,
  onSelectChoice,
}: ChoiceListProps) {
  return (
    <fieldset className="choices-fieldset">
      <legend className="visually-hidden">Choose the correct answer</legend>
      <div className="choices-grid">
        {choices.map((choice) => {
          const isSelected = lastResult?.userAnswer === choice.surface;
          const isCorrectChoice = choice.surface === correctAnswer;
          const stateClass = getChoiceStateClass({
            status,
            isCorrectChoice,
            isSelected,
          });

          return (
            <button
              key={choice.surface}
              type="button"
              lang="ja"
              className={`choice-btn ${stateClass}`}
              disabled={status !== "answering"}
              aria-pressed={isSelected}
              onClick={() => onSelectChoice(choice.surface, blankId)}
            >
              <span className="choice-btn__surface">{choice.surface}</span>
              {choice.reading !== choice.surface && (
                <span className="choice-btn__reading">({choice.reading})</span>
              )}
              {status === "reviewed" && isCorrectChoice && (
                <span className="visually-hidden"> (Correct answer)</span>
              )}
              {status === "reviewed" && isSelected && !isCorrectChoice && (
                <span className="visually-hidden"> (Your choice, incorrect)</span>
              )}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Props for {@link TypedAnswerForm}. */
interface TypedAnswerFormProps {
  /** Current controlled text input value. */
  readonly value: string;
  /** Validation error message, or `null` if valid. */
  readonly error: string | null;
  /** Whether the input is disabled (e.g., after submitting for review). */
  readonly disabled: boolean;
  /** Whether the submit button should be rendered. */
  readonly showSubmit: boolean;
  /** Callback invoked when the input text changes. */
  readonly onChange: (value: string) => void;
  /** Form submission handler. */
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

/**
 * Controlled Japanese text-input form for `"typed"` quiz mode.
 * Guards against premature submission on `Enter` while an IME composition
 * (`event.nativeEvent.isComposing`) is active.
 *
 * @param props - Component props.
 */
function TypedAnswerForm({
  value,
  error,
  disabled,
  showSubmit,
  onChange,
  onSubmit,
}: TypedAnswerFormProps) {
  const inputId = useId();
  const inputHintId = useId();
  const inputErrorId = useId();

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && event.nativeEvent.isComposing) {
      event.preventDefault();
    }
  }

  return (
    <form className="typed-form" onSubmit={onSubmit} noValidate>
      <div className="field-stack">
        <label htmlFor={inputId}>Your answer</label>
        <span id={inputHintId} className="field-hint">
          Enter kanji or hiragana.
        </span>
        <input
          id={inputId}
          name="answer"
          type="text"
          lang="ja"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          disabled={disabled}
          aria-describedby={error ? `${inputHintId} ${inputErrorId}` : inputHintId}
          aria-invalid={error ? true : undefined}
          value={value}
          onKeyDown={handleInputKeyDown}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
        {error && (
          <p id={inputErrorId} role="alert" className="field-error">
            {error}
          </p>
        )}
      </div>

      {showSubmit && (
        <div className="form-actions">
          <button type="submit" className="btn btn--primary">
            Check answer
          </button>
        </div>
      )}
    </form>
  );
}

/** Props for {@link AnswerFeedback}. */
interface AnswerFeedbackProps {
  /** Evaluation result for the just-answered question. */
  readonly result: QuizItemResult;
  /** Whether the current question is the final item in the quiz. */
  readonly isLastQuestion: boolean;
  /** Ref attached to the primary advance button for focus management on review. */
  readonly nextButtonRef: RefObject<HTMLButtonElement | null>;
  /** Callback invoked when advancing to the next question or summary. */
  readonly onNext: () => void;
}

/**
 * Displays immediate correctness feedback, expected reading, and the
 * button to advance to the next question or final summary.
 *
 * @param props - Component props.
 */
function AnswerFeedback({
  result,
  isLastQuestion,
  nextButtonRef,
  onNext,
}: AnswerFeedbackProps) {
  const hasDistinctKana = result.expectedKana !== result.expectedAnswer;

  return (
    <div className="feedback-panel">
      <div
        role="status"
        aria-live="polite"
        className={`alert ${result.isCorrect ? "alert--success" : "alert--error"}`}
      >
        {result.isCorrect ? (
          <p>
            <strong>✓ Correct!</strong>{" "}
            <span lang="ja">{result.expectedAnswer}</span>
            {hasDistinctKana && (
              <>
                {" "}
                (<span lang="ja">{result.expectedKana}</span>)
              </>
            )}
          </p>
        ) : (
          <p>
            <strong>✕ Incorrect.</strong> You answered{" "}
            <span lang="ja">{result.userAnswer}</span>. Correct answer:{" "}
            <strong lang="ja">{result.expectedAnswer}</strong>
            {hasDistinctKana && (
              <>
                {" "}
                (<span lang="ja">{result.expectedKana}</span>)
              </>
            )}
            .
          </p>
        )}
      </div>

      <div className="form-actions">
        <button
          ref={nextButtonRef}
          type="button"
          className="btn btn--primary"
          onClick={onNext}
        >
          {isLastQuestion ? "View summary" : "Next question"}
        </button>
      </div>
    </div>
  );
}

/**
 * Interactive question runner that renders the current sentence prompt, grammar hint,
 * multiple-choice or typed answer controls, and post-submission review feedback.
 *
 * @param props - Component props.
 */
export function QuizRunner({
  session,
  onSubmitAnswer,
  onNextQuestion,
}: QuizRunnerProps) {
  const [typedInput, setTypedInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);

  const item = getCurrentQuizItem(session);
  const total = session.quiz.items.length;
  const questionNumber = session.currentIndex + 1;

  useEffect(() => {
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
  const filledBlanks = lastResult
    ? buildReviewedBlankFill(blank, lastResult)
    : undefined;
  const choices = getActiveChoices(session.quiz.mode, blank);

  function handleTypedSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (session.status !== "answering") {
      return;
    }

    if (typedInput.trim().length === 0) {
      setInputError("Enter an answer before checking.");
      return;
    }

    setInputError(null);
    onSubmitAnswer(typedInput, blankId);
  }

  function handleNext() {
    setTypedInput("");
    setInputError(null);
    onNextQuestion();
  }

  return (
    <section className="card">
      <div className="runner-header">
        <p className="progress-label">
          Question {questionNumber} of {total}
        </p>
        <span className="badge">
          {blank.type === "particle" ? "Particle" : "Form"}
        </span>
      </div>

      <progress
        className="quiz-progress"
        value={session.status === "reviewed" ? questionNumber : session.currentIndex}
        max={total}
        aria-label={`Question ${questionNumber} of ${total}`}
      />

      <h1 ref={headingRef} tabIndex={-1} className="runner-heading">
        Complete the sentence
      </h1>

      <div className="prompt-box">
        <FuriganaSentence
          segments={item.segments}
          filledBlanks={filledBlanks}
          className="sentence--prompt"
        />

        {blank.hint && (
          <div className="hint-box" aria-label="Grammar hint">
            <span className="hint-box__label">Hint:</span>
            <span lang="ja" className="hint-box__word">
              <ruby>
                {blank.hint.dictionary_form}
                <rp>(</rp>
                <rt>{blank.hint.dictionary_reading}</rt>
                <rp>)</rp>
              </ruby>
            </span>
            <span aria-hidden="true">→</span>
            <span className="hint-box__target">{blank.hint.target_label}</span>
          </div>
        )}
      </div>

      {choices ? (
        <ChoiceList
          choices={choices}
          blankId={blankId}
          correctAnswer={blank.answer}
          status={session.status}
          lastResult={lastResult}
          onSelectChoice={onSubmitAnswer}
        />
      ) : (
        <TypedAnswerForm
          value={typedInput}
          error={inputError}
          disabled={session.status !== "answering"}
          showSubmit={session.status === "answering"}
          onChange={(value) => {
            setInputError(null);
            setTypedInput(value);
          }}
          onSubmit={handleTypedSubmit}
        />
      )}

      {lastResult && (
        <AnswerFeedback
          result={lastResult}
          isLastQuestion={questionNumber === total}
          nextButtonRef={nextButtonRef}
          onNext={handleNext}
        />
      )}
    </section>
  );
}
