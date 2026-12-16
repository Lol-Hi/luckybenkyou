import type {
  CreateQuizRequest,
  JLPTLevel,
  MetaResponse,
  QuizMode,
  QuizType,
} from "@luckybenkyou/api-client";
import { useId, useState, type FormEvent } from "react";

interface QuizSetupProps {
  readonly meta?: MetaResponse;
  readonly isLoadingMeta: boolean;
  readonly metaError: Error | null;
  readonly onRetryMeta: () => void;
  readonly isStarting: boolean;
  readonly startError: Error | null;
  readonly onStartQuiz: (request: CreateQuizRequest) => void;
}

const TOPIC_LABELS: Record<string, string> = {
  copula: "Copula (だ / です)",
  particles: "Particles (助詞)",
  "transitive-verbs": "Transitive Verbs",
  adjectives: "Adjectives (い / な)",
  advice: "Advice (〜ほうがいい)",
};

const QUIZ_TYPE_LABELS: Record<QuizType, string> = {
  particle: "Particle",
  form: "Conjugated form",
};

const QUIZ_MODE_LABELS: Record<QuizMode, string> = {
  multiple_choice: "Multiple choice",
  typed: "Typed input",
};

function formatTopicLabel(topic: string): string {
  return (
    TOPIC_LABELS[topic] ??
    topic
      .split("-")
      .map((part) => (part[0] ? part[0].toUpperCase() + part.slice(1) : part))
      .join(" ")
  );
}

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
  const [selectedLevel, setSelectedLevel] = useState<JLPTLevel | null>(null);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<QuizType[] | null>(null);
  const [selectedMode, setSelectedMode] = useState<QuizMode | null>(null);
  const [count, setCount] = useState<number>(2);
  const [validationError, setValidationError] = useState<string | null>(null);

  if (isLoadingMeta) {
    return (
      <section className="card" aria-busy="true">
        <h1 tabIndex={-1}>Configure Your Quiz</h1>
        <p>Loading available grammar topics and quiz modes…</p>
        <progress aria-label="Loading quiz metadata" />
      </section>
    );
  }

  if (metaError || !meta) {
    return (
      <section className="card">
        <h1 tabIndex={-1}>Configure Your Quiz</h1>
        <div role="alert" className="alert alert--error">
          <p>
            Unable to load quiz metadata:{" "}
            {metaError?.message ?? "Unknown error."}
          </p>
          <button type="button" className="btn btn--secondary" onClick={onRetryMeta}>
            Retry
          </button>
        </div>
      </section>
    );
  }

  const activeLevel = selectedLevel ?? meta.levels[0] ?? "N5";
  const activeTypes = selectedTypes ?? [...meta.quiz_types];
  const activeMode = selectedMode ?? meta.quiz_modes[0] ?? "multiple_choice";

  function toggleTopic(topic: string) {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic],
    );
  }

  function toggleQuizType(quizType: QuizType) {
    setValidationError(null);
    setSelectedTypes((prev) => {
      const current = prev ?? [...meta!.quiz_types];
      return current.includes(quizType)
        ? current.filter((item) => item !== quizType)
        : [...current, quizType];
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (activeTypes.length === 0) {
      setValidationError("Select at least one question type.");
      return;
    }

    if (!Number.isInteger(count) || count < 1 || count > 20) {
      setValidationError("Question count must be between 1 and 20.");
      return;
    }

    setValidationError(null);
    onStartQuiz({
      level: activeLevel,
      topics: selectedTopics.length > 0 ? selectedTopics : undefined,
      quiz_types: activeTypes,
      mode: activeMode,
      count,
    });
  }

  return (
    <section className="card">
      <h1 tabIndex={-1}>Configure Your Quiz</h1>
      <p className="lead">
        Practice Japanese grammar particles and verb/adjective conjugations in
        context.
      </p>

      <form className="setup-form" onSubmit={handleSubmit} noValidate>
        <fieldset className="field-group">
          <legend>JLPT Level</legend>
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

        <fieldset className="field-group">
          <legend>Topics (optional — leave unchecked for all)</legend>
          <div className="option-grid">
            {meta.topics.map((topic) => (
              <label key={topic} className="choice-pill">
                <input
                  type="checkbox"
                  name="topics"
                  value={topic}
                  checked={selectedTopics.includes(topic)}
                  onChange={() => toggleTopic(topic)}
                />
                <span>{formatTopicLabel(topic)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="field-group">
          <legend>Question Types</legend>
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
        </fieldset>

        <fieldset className="field-group">
          <legend>Answer Mode</legend>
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
            Choose between 1 and 20 questions.
          </span>
          <input
            id={countId}
            name="count"
            type="number"
            inputMode="numeric"
            min={1}
            max={20}
            required
            aria-describedby={countHintId}
            value={Number.isNaN(count) ? "" : count}
            onChange={(event) => {
              setValidationError(null);
              const parsed = event.currentTarget.valueAsNumber;
              setCount(Number.isNaN(parsed) ? 0 : parsed);
            }}
          />
        </div>

        {(validationError || startError) && (
          <div role="alert" className="alert alert--error">
            {validationError ?? startError?.message}
          </div>
        )}

        <div className="form-actions">
          <button
            type="submit"
            className="btn btn--primary"
            disabled={isStarting}
            aria-busy={isStarting}
          >
            {isStarting ? "Generating Quiz…" : "Start Quiz"}
          </button>
        </div>
      </form>
    </section>
  );
}
