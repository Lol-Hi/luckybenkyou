import type {
  CreateQuizRequest,
  JLPTLevel,
  MetaResponse,
  QuizMode,
  QuizType,
} from "@luckybenkyou/api-client";
import {
  MAX_QUIZ_COUNT,
  MIN_QUIZ_COUNT,
  QUIZ_MODE_LABELS,
  QUIZ_TYPE_LABELS,
  formatQuizApiError,
  formatTopicLabel,
  validateQuizCount,
} from "@luckybenkyou/quiz-core";
import { useId, useState, type FormEvent } from "react";

const DEFAULT_QUIZ_COUNT = 2;

/** Props for {@link QuizSetup}. */
interface QuizSetupProps {
  /** Available quiz metadata fetched from `/v1/meta`, if loaded. */
  readonly meta?: MetaResponse;
  /** Whether the initial metadata request is currently pending. */
  readonly isLoadingMeta: boolean;
  /** Error returned while fetching metadata, or `null` if none. */
  readonly metaError: Error | null;
  /** Callback to retry fetching quiz metadata after an error. */
  readonly onRetryMeta: () => void;
  /** Whether a quiz creation request is currently in flight. */
  readonly isStarting: boolean;
  /** Error returned while starting a quiz, or `null` if none. */
  readonly startError: Error | null;
  /** Callback invoked with validated quiz parameters when the user starts a quiz. */
  readonly onStartQuiz: (request: CreateQuizRequest) => void;
}

/**
 * Quiz configuration form allowing learners to select JLPT level, optional topics,
 * question types, answer mode, and question count before starting a session.
 *
 * @param props - Component props.
 */
export function QuizSetup({
  meta,
  isLoadingMeta,
  metaError,
  onRetryMeta,
  isStarting,
  startError,
  onStartQuiz,
}: QuizSetupProps) {
  const countId = useId();
  const countHintId = useId();
  const countErrorId = useId();
  const topicsErrorId = useId();
  const typesErrorId = useId();
  const [selectedLevel, setSelectedLevel] = useState<JLPTLevel | null>(null);
  const [selectedTopics, setSelectedTopics] = useState<string[] | null>(null);
  const [selectedTypes, setSelectedTypes] = useState<QuizType[] | null>(null);
  const [selectedMode, setSelectedMode] = useState<QuizMode | null>(null);
  const [countInput, setCountInput] = useState<string>(String(DEFAULT_QUIZ_COUNT));
  const [topicsError, setTopicsError] = useState<string | null>(null);
  const [typesError, setTypesError] = useState<string | null>(null);
  const [countError, setCountError] = useState<string | null>(null);

  if (isLoadingMeta) {
    return (
      <section className="card" aria-busy="true">
        <h1 tabIndex={-1}>Set up your quiz</h1>
        <p>Loading quiz options…</p>
        <progress aria-label="Loading quiz options" />
      </section>
    );
  }

  if (metaError || !meta) {
    return (
      <section className="card">
        <h1 tabIndex={-1}>Set up your quiz</h1>
        <div role="alert" className="alert alert--error">
          <p>{formatQuizApiError(metaError, "meta")}</p>
          <button type="button" className="btn btn--secondary" onClick={onRetryMeta}>
            Try again
          </button>
        </div>
      </section>
    );
  }

  const defaultTopics = meta.topics;
  const defaultQuizTypes = meta.quiz_types;
  const activeLevel = selectedLevel ?? meta.levels[0] ?? "N5";
  const activeTopics = selectedTopics ?? [...defaultTopics];
  const activeTypes = selectedTypes ?? [...defaultQuizTypes];
  const activeMode = selectedMode ?? meta.quiz_modes[0] ?? "multiple_choice";
  const allTopicsSelected = activeTopics.length === defaultTopics.length;

  function toggleTopic(topic: string) {
    setTopicsError(null);
    setSelectedTopics((prev) => {
      const current = prev ?? [...defaultTopics];
      return current.includes(topic)
        ? current.filter((item) => item !== topic)
        : [...current, topic];
    });
  }

  function handleToggleAllTopics() {
    setTopicsError(null);
    setSelectedTopics(allTopicsSelected ? [] : [...defaultTopics]);
  }

  /**
   * Toggles a quiz type selection and clears any prior validation error,
   * initializing from `defaultQuizTypes` when no explicit selection exists yet.
   *
   * @param quizType - Question type to add or remove from the active selection.
   */
  function toggleQuizType(quizType: QuizType) {
    setTypesError(null);
    setSelectedTypes((prev) => {
      const current = prev ?? [...defaultQuizTypes];
      return current.includes(quizType)
        ? current.filter((item) => item !== quizType)
        : [...current, quizType];
    });
  }

  /**
   * Validates selected topics, question types, and whole-number bounds for `count`
   * before dispatching `onStartQuiz`; omits `topics` when all are checked.
   *
   * @param event - Form submission event.
   */
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextTopicsError =
      activeTopics.length === 0 ? "Select at least one topic to start." : null;
    const nextTypesError =
      activeTypes.length === 0
        ? "Select at least one question type to start."
        : null;
    const countResult = validateQuizCount(countInput);
    const nextCountError = countResult.ok ? null : countResult.error;

    setTopicsError(nextTopicsError);
    setTypesError(nextTypesError);
    setCountError(nextCountError);

    if (nextTopicsError || nextTypesError || !countResult.ok) {
      return;
    }

    onStartQuiz({
      level: activeLevel,
      topics: allTopicsSelected ? undefined : activeTopics,
      quiz_types: activeTypes,
      mode: activeMode,
      count: countResult.count,
    });
  }

  return (
    <section className="card">
      <h1 tabIndex={-1}>Set up your quiz</h1>
      <p className="lead">
        Practice Japanese grammar particles and verb or adjective conjugations in
        context.
      </p>

      <form className="setup-form" onSubmit={handleSubmit} noValidate>
        <fieldset className="field-group">
          <legend>JLPT level</legend>
          <div className="option-row">
            {meta.levels.map((level) => (
              <label key={level} className="choice-pill">
                <input
                  type="radio"
                  name="level"
                  value={level}
                  checked={activeLevel === level}
                  onChange={() => setSelectedLevel(level)}
                />
                <span>{level}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset
          className="field-group"
          aria-describedby={topicsError ? topicsErrorId : undefined}
        >
          <legend>Topics</legend>
          <div className="field-group__toolbar">
            <button
              type="button"
              className="btn btn--secondary btn--compact"
              onClick={handleToggleAllTopics}
            >
              {allTopicsSelected ? "Clear all" : "Select all"}
            </button>
          </div>
          <div className="option-grid">
            {meta.topics.map((topic) => (
              <label key={topic} className="choice-pill">
                <input
                  type="checkbox"
                  name="topics"
                  value={topic}
                  checked={activeTopics.includes(topic)}
                  onChange={() => toggleTopic(topic)}
                />
                <span>{formatTopicLabel(topic)}</span>
              </label>
            ))}
          </div>
          {topicsError && (
            <p id={topicsErrorId} role="alert" className="field-error">
              {topicsError}
            </p>
          )}
        </fieldset>

        <fieldset
          className="field-group"
          aria-describedby={typesError ? typesErrorId : undefined}
        >
          <legend>Question types</legend>
          <div className="option-row">
            {meta.quiz_types.map((quizType) => (
              <label key={quizType} className="choice-pill">
                <input
                  type="checkbox"
                  name="quiz_types"
                  value={quizType}
                  checked={activeTypes.includes(quizType)}
                  onChange={() => toggleQuizType(quizType)}
                />
                <span>{QUIZ_TYPE_LABELS[quizType]}</span>
              </label>
            ))}
          </div>
          {typesError && (
            <p id={typesErrorId} role="alert" className="field-error">
              {typesError}
            </p>
          )}
        </fieldset>

        <fieldset className="field-group">
          <legend>Answer mode</legend>
          <div className="option-row">
            {meta.quiz_modes.map((mode) => (
              <label key={mode} className="choice-pill">
                <input
                  type="radio"
                  name="mode"
                  value={mode}
                  checked={activeMode === mode}
                  onChange={() => setSelectedMode(mode)}
                />
                <span>{QUIZ_MODE_LABELS[mode]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="field-stack">
          <label htmlFor={countId}>Number of questions</label>
          <span id={countHintId} className="field-hint">
            Choose between {MIN_QUIZ_COUNT} and {MAX_QUIZ_COUNT} questions.
          </span>
          <input
            id={countId}
            name="count"
            type="text"
            inputMode="numeric"
            required
            aria-invalid={countError ? true : undefined}
            aria-describedby={
              countError ? `${countHintId} ${countErrorId}` : countHintId
            }
            value={countInput}
            onBlur={() => {
              const result = validateQuizCount(countInput);
              setCountError(result.ok ? null : result.error);
            }}
            onChange={(event) => {
              setCountError(null);
              setCountInput(event.currentTarget.value);
            }}
          />
          {countError && (
            <p id={countErrorId} role="alert" className="field-error">
              {countError}
            </p>
          )}
        </div>

        {startError && (
          <div role="alert" className="alert alert--error">
            {formatQuizApiError(startError, "startQuiz")}
          </div>
        )}

        <div className="form-actions">
          <button
            type="submit"
            className="btn btn--primary"
            disabled={isStarting}
            aria-busy={isStarting}
          >
            {isStarting ? "Starting quiz…" : "Start quiz"}
          </button>
        </div>
      </form>
    </section>
  );
}
