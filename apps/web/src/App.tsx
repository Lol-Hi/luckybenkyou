import type { CreateQuizRequest, Quiz } from "@luckybenkyou/api-client";
import {
  OPENJLPT_ATTRIBUTION,
  createQuizSession,
  getQuizSummary,
  nextQuestion,
  submitAnswer,
  type QuizSessionState,
} from "@luckybenkyou/quiz-core";
import {
  APP_LOGO_HORIZONTAL_ASSET,
  SKETCH_SEEDS,
} from "@luckybenkyou/sketch-kit";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { QuizRunner } from "./components/QuizRunner.js";
import { QuizSetup } from "./components/QuizSetup.js";
import { QuizSummary } from "./components/QuizSummary.js";
import { SketchButton } from "./components/sketch/SketchButton.js";
import { SketchSwitch } from "./components/sketch/SketchSwitch.js";
import { SketchVector } from "./components/sketch/SketchVector.js";
import { quizApi } from "./lib/api.js";

/**
 * Top-level LuckyBenkyou application shell coordinating the ruled-notebook
 * header controls, quiz setup, active question progression, and summary review.
 */
export function App() {
  const [session, setSession] = useState<QuizSessionState | null>(null);
  const [showFurigana, setShowFurigana] = useState(true);

  const metaQuery = useQuery({
    queryKey: ["meta"],
    queryFn: () => quizApi.getMeta(),
  });

  const createQuizMutation = useMutation({
    mutationFn: (request: CreateQuizRequest) => quizApi.createQuiz(request),
    onSuccess: (quiz: Quiz) => {
      setSession(createQuizSession(quiz));
    },
  });

  useEffect(() => {
    if (!session) {
      document.title = "Setup | LuckyBenkyou";
    } else if (session.status === "completed") {
      document.title = "Quiz Summary | LuckyBenkyou";
    } else {
      document.title = `Question ${session.currentIndex + 1} of ${session.quiz.items.length} | LuckyBenkyou`;
    }
  }, [session]);

  function handleReset() {
    createQuizMutation.reset();
    setSession(null);
  }

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header className="app-header">
        <button
          type="button"
          className="app-header__logo-btn"
          aria-label="LuckyBenkyou home"
          onClick={handleReset}
        >
          <SketchVector
            asset={APP_LOGO_HORIZONTAL_ASSET}
            width={180}
            height={42}
            ariaHidden
          />
        </button>

        <div className="app-header__actions">
          <div className="header-toggle">
            <span className="header-toggle__label">Show Furigana</span>
            <SketchSwitch
              label="Show Furigana"
              checked={showFurigana}
              onChange={setShowFurigana}
              offText="OFF"
              onText="ON"
              seed={SKETCH_SEEDS.switchTrack}
            />
          </div>

          <div className="header-toggle">
            <span className="header-toggle__label header-toggle__label--disabled">
              Language
            </span>
            <SketchSwitch
              label="Language"
              checked={false}
              onChange={() => {}}
              disabled
              offText="EN"
              onText="日"
              seed={SKETCH_SEEDS.switchTrack + 2}
            />
          </div>

          <SketchButton
            variant="secondary"
            disabled
            className="sketch-btn--compact"
            seed={SKETCH_SEEDS.secondaryButton + 10}
          >
            Log In
          </SketchButton>
        </div>
      </header>

      <main id="main-content" className="app-main" tabIndex={-1}>
        {!session && (
          <QuizSetup
            meta={metaQuery.data}
            isLoadingMeta={metaQuery.isPending}
            metaError={metaQuery.error}
            onRetryMeta={() => {
              void metaQuery.refetch();
            }}
            isStarting={createQuizMutation.isPending}
            startError={createQuizMutation.error}
            onStartQuiz={(request) => createQuizMutation.mutate(request)}
          />
        )}

        {session && session.status !== "completed" && (
          <QuizRunner
            session={session}
            showFurigana={showFurigana}
            onBack={handleReset}
            onSubmitAnswer={(answer, blankId) =>
              setSession((prev) =>
                prev ? submitAnswer(prev, answer, blankId) : prev,
              )
            }
            onNextQuestion={() =>
              setSession((prev) => (prev ? nextQuestion(prev) : prev))
            }
          />
        )}

        {session && session.status === "completed" && (
          <QuizSummary
            summary={getQuizSummary(session)}
            showFurigana={showFurigana}
            onNewQuiz={handleReset}
          />
        )}
      </main>

      <footer className="app-footer">
        <p className="attribution">{OPENJLPT_ATTRIBUTION}</p>
        <p className="footer-credit">
          Created by{" "}
          <a
            href="https://github.com/Lol-Hi/luckybenkyou"
            target="_blank"
            rel="noreferrer"
          >
            Lol-Hi
          </a>
        </p>
      </footer>
    </div>
  );
}
