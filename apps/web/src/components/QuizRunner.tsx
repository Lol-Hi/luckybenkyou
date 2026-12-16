import {
  getCurrentQuizItem,
  type QuizSessionState,
} from "@luckybenkyou/quiz-core";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { FuriganaSentence, type BlankFill } from "./FuriganaSentence.js";

interface QuizRunnerProps {
  readonly session: QuizSessionState;
  readonly onSubmitAnswer: (answer: string, blankId?: string) => void;
  readonly onNextQuestion: () => void;
}

export function QuizRunner({
  session,
  onSubmitAnswer,
  onNextQuestion,
}: QuizRunnerProps) {
  const [typedInput, setTypedInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const inputId = useId();
  const inputHintId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);

  const item = getCurrentQuizItem(session);
  const total = session.quiz.items.length;
  const questionNumber = session.currentIndex + 1;

  useEffect(() => {
    setTypedInput("");
    setInputError(null);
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

  const lastResult =
    session.status === "reviewed"
      ? session.results[session.results.length - 1]
      : undefined;

  const filledBlanks: Record<string, BlankFill> | undefined = lastResult
    ? {
        [blank.id]: {
          text: blank.answer,
          state: lastResult.isCorrect ? "correct" : "incorrect",
        },
      }
    : undefined;

  const isMultipleChoice =
    session.quiz.mode === "multiple_choice" &&
    Array.isArray(blank.choices) &&
    blank.choices.length > 0;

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
    onSubmitAnswer(typedInput, blank!.id);
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && event.nativeEvent.isComposing) {
      event.preventDefault();
    }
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

      {isMultipleChoice ? (
        <fieldset className="choices-fieldset">
          <legend className="visually-hidden">Choose the correct answer</legend>
          <div className="choices-grid">
            {blank.choices!.map((choice) => {
              const isSelected = lastResult?.userAnswer === choice.surface;
              const isCorrectChoice = choice.surface === blank.answer;
              let choiceStateClass = "";
              if (session.status === "reviewed") {
                if (isCorrectChoice) {
                  choiceStateClass = "choice-btn--correct";
                } else if (isSelected) {
                  choiceStateClass = "choice-btn--incorrect";
                }
              }

              return (
                <button
                  key={choice.surface}
                  type="button"
                  lang="ja"
                  className={`choice-btn ${choiceStateClass}`}
                  disabled={session.status !== "answering"}
                  aria-pressed={isSelected}
                  onClick={() => onSubmitAnswer(choice.surface, blank.id)}
                >
                  <span className="choice-btn__surface">{choice.surface}</span>
                  {choice.reading !== choice.surface && (
                    <span className="choice-btn__reading">({choice.reading})</span>
                  )}
                  {session.status === "reviewed" && isCorrectChoice && (
                    <span className="visually-hidden"> (Correct answer)</span>
                  )}
                  {session.status === "reviewed" && isSelected && !isCorrectChoice && (
                    <span className="visually-hidden"> (Your choice, incorrect)</span>
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <form className="typed-form" onSubmit={handleTypedSubmit} noValidate>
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
              disabled={session.status !== "answering"}
              aria-describedby={inputHintId}
              aria-invalid={inputError ? true : undefined}
              value={typedInput}
              onKeyDown={handleInputKeyDown}
              onChange={(event) => {
                setInputError(null);
                setTypedInput(event.currentTarget.value);
              }}
            />
          </div>

          {inputError && (
            <div role="alert" className="alert alert--error">
              {inputError}
            </div>
          )}

          {session.status === "answering" && (
            <div className="form-actions">
              <button type="submit" className="btn btn--primary">
                Check Answer
              </button>
            </div>
          )}
        </form>
      )}

      {lastResult && (
        <div className="feedback-panel">
          <div
            role="status"
            aria-live="polite"
            className={`alert ${
              lastResult.isCorrect ? "alert--success" : "alert--error"
            }`}
          >
            {lastResult.isCorrect ? (
              <p>
                <strong>✓ Correct!</strong>{" "}
                <span lang="ja">{lastResult.expectedAnswer}</span>
                {lastResult.expectedKana !== lastResult.expectedAnswer && (
                  <>
                    {" "}
                    (<span lang="ja">{lastResult.expectedKana}</span>)
                  </>
                )}
              </p>
            ) : (
              <p>
                <strong>✕ Incorrect.</strong> You answered{" "}
                <span lang="ja">{lastResult.userAnswer}</span>. Correct answer:{" "}
                <strong lang="ja">{lastResult.expectedAnswer}</strong>
                {lastResult.expectedKana !== lastResult.expectedAnswer && (
                  <>
                    {" "}
                    (<span lang="ja">{lastResult.expectedKana}</span>)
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
              onClick={onNextQuestion}
            >
              {questionNumber === total ? "View Summary" : "Next Question"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
