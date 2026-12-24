import type {
  CreateQuizRequest,
  JLPTLevel,
  MetaResponse,
} from "@luckybenkyou/api-client";
import {
  MAX_QUIZ_COUNT,
  MIN_QUIZ_COUNT,
  formatQuizApiError,
} from "@luckybenkyou/quiz-core";
import {
  APP_LOGO_STACKED_ASSET,
  SKETCH_SEEDS,
} from "@luckybenkyou/sketch-kit";
import { useState, type FormEvent } from "react";
import { SketchButton } from "./sketch/SketchButton.js";
import { SketchCheckbox } from "./sketch/SketchCheckbox.js";
import { SketchDropdown } from "./sketch/SketchDropdown.js";
import { SketchSlider } from "./sketch/SketchSlider.js";
import { SketchVector } from "./sketch/SketchVector.js";

const DEFAULT_QUIZ_COUNT = 2;
const SYLLABUS_OPTIONS = [{ value: "JLPT", label: "JLPT" }] as const;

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
 * Hand-drawn ruled-notebook quiz configuration screen with Syllabus and Level
 * dropdowns, Quiz Type checkboxes, Quiz Length slider, and Start CTA.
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
  const [syllabus, setSyllabus] = useState("JLPT");
  const [selectedLevel, setSelectedLevel] = useState<JLPTLevel | null>(null);
  const [grammarEnabled, setGrammarEnabled] = useState(true);
  const [count, setCount] = useState(DEFAULT_QUIZ_COUNT);

  if (isLoadingMeta) {
    return (
      <section className="setup-screen" aria-busy="true">
        <div className="setup-logo">
          <SketchVector
            asset={APP_LOGO_STACKED_ASSET}
            width={220}
            height={151}
            ariaLabel="LuckyBenkyou"
          />
        </div>
        <h1 className="visually-hidden" tabIndex={-1}>
          Set up your quiz
        </h1>
        <p>Loading quiz options…</p>
        <progress aria-label="Loading quiz options" />
      </section>
    );
  }

  if (metaError || !meta) {
    return (
      <section className="setup-screen">
        <div className="setup-logo">
          <SketchVector
            asset={APP_LOGO_STACKED_ASSET}
            width={220}
            height={151}
            ariaLabel="LuckyBenkyou"
          />
        </div>
        <h1 className="visually-hidden" tabIndex={-1}>
          Set up your quiz
        </h1>
        <div role="alert" className="sketch-alert">
          <p>{formatQuizApiError(metaError, "meta")}</p>
          <SketchButton variant="secondary" onClick={onRetryMeta}>
            Try again
          </SketchButton>
        </div>
      </section>
    );
  }

  const activeLevel = selectedLevel ?? meta.levels[0] ?? "N5";
  const levelOptions = meta.levels.map((level) => ({
    value: level,
    label: level,
  }));

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!grammarEnabled || isStarting || !meta) {
      return;
    }

    onStartQuiz({
      level: activeLevel,
      topics: undefined,
      quiz_types: meta.quiz_types,
      mode: "multiple_choice",
      count,
    });
  }

  return (
    <section className="setup-screen">
      <div className="setup-logo">
        <SketchVector
          asset={APP_LOGO_STACKED_ASSET}
          width={220}
          height={151}
          ariaLabel="LuckyBenkyou"
        />
      </div>

      <h1 className="visually-hidden" tabIndex={-1}>
        Set up your quiz
      </h1>

      <form className="setup-screen" onSubmit={handleSubmit} noValidate>
        <div className="setup-dropdowns">
          <SketchDropdown
            label="Syllabus"
            options={SYLLABUS_OPTIONS}
            value={syllabus}
            onChange={setSyllabus}
            seed={SKETCH_SEEDS.dropdown}
          />

          <SketchDropdown
            label="Level"
            options={levelOptions}
            value={activeLevel}
            onChange={(next) => setSelectedLevel(next as JLPTLevel)}
            seed={SKETCH_SEEDS.dropdown + 10}
          />
        </div>

        <div className="setup-section">
          <p className="setup-section__title">Quiz Type</p>
          <div className="setup-checkbox-row">
            <SketchCheckbox
              label="Grammar"
              checked={grammarEnabled}
              onChange={setGrammarEnabled}
              seed={SKETCH_SEEDS.checkbox}
            />
            <SketchCheckbox
              label="Vocabulary"
              checked={false}
              disabled
              onChange={() => {}}
              seed={SKETCH_SEEDS.checkbox + 10}
            />
            <SketchCheckbox
              label="Kanji"
              checked={false}
              disabled
              onChange={() => {}}
              seed={SKETCH_SEEDS.checkbox + 20}
            />
          </div>
          {!grammarEnabled && (
            <p role="alert" className="field-error">
              Select at least one quiz type to start.
            </p>
          )}
        </div>

        <SketchSlider
          label="Quiz Length"
          min={MIN_QUIZ_COUNT}
          max={MAX_QUIZ_COUNT}
          value={count}
          onChange={setCount}
        />

        {startError && (
          <div role="alert" className="sketch-alert">
            <p>{formatQuizApiError(startError, "startQuiz")}</p>
          </div>
        )}

        <div className="setup-actions">
          <SketchButton
            type="submit"
            variant="start"
            disabled={!grammarEnabled || isStarting}
            ariaBusy={isStarting}
          >
            {isStarting ? "Starting…" : "Start"}
          </SketchButton>
        </div>
      </form>
    </section>
  );
}
