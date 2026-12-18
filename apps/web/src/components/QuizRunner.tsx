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

interface QuizRunnerProps {
  readonly session: QuizSessionState;
  readonly onSubmitAnswer: (answer: string, blankId?: string) => void;
  readonly onNextQuestion: () => void;
}

interface ChoiceStateParams {
  readonly status: QuizSessionStatus;
  readonly isCorrectChoice: boolean;
  readonly isSelected: boolean;
}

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

interface ChoiceListProps {
  readonly choices: readonly Choice[];
  readonly blankId: string;
  readonly correctAnswer: string;
  readonly status: QuizSessionStatus;
  readonly lastResult: QuizItemResult | undefined;
  readonly onSelectChoice: (surface: string, blankId: string) => void;
}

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

interface TypedAnswerFormProps {
  readonly value: string;
  readonly error: string | null;
  readonly disabled: boolean;
  readonly showSubmit: boolean;
  readonly onChange: (value: string) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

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
          Enter kanji or hiragana (full-width and extra spaces are normalized).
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
          aria-describedby={inputHintId}
          aria-invalid={error ? true : undefined}
          value={value}
          onKeyDown={handleInputKeyDown}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      </div>

      {error && (
        <div role="alert" className="alert alert--error">
          {error}
        </div>
      )}

      {showSubmit && (
        <div className="form-actions">
          <button type="submit" className="btn btn--primary">
            Check Answer
          </button>
        </div>
      )}
    </form>
  );
}

interface AnswerFeedbackProps {
  readonly result: QuizItemResult;
  readonly isLastQuestion: boolean;
  readonly nextButtonRef: RefObject<HTMLButtonElement | null>;
  readonly onNext: () => void;
}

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
          {isLastQuestion ? "View Summary" : "Next Question"}
        </button>
      </div>
    </div>
  );
}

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
      setInputError("Please enter an answer before checking.");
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
