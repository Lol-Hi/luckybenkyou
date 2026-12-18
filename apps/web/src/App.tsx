import type { CreateQuizRequest, Quiz } from "@luckybenkyou/api-client";
import {
  OPENJLPT_ATTRIBUTION,
  createQuizSession,
  getQuizSummary,
  nextQuestion,
  submitAnswer,
  type QuizSessionState,
} from "@luckybenkyou/quiz-core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { QuizRunner } from "./components/QuizRunner.js";
import { QuizSetup } from "./components/QuizSetup.js";
import { QuizSummary } from "./components/QuizSummary.js";
import { quizApi } from "./lib/api.js";

/**
 * Top-level LuckyBenkyou application shell coordinating metadata loading,
 * quiz setup, active question progression, and summary review.
 */
export function App() {
  const [session, setSession] = useState<QuizSessionState | null>(null);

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
        <div className="app-header__brand">
          <span className="app-header__title">LuckyBenkyou</span>
          <span className="app-header__subtitle" lang="ja">
            日本語文法クイズ
          </span>
        </div>

        <div className="app-header__actions">
          {metaQuery.data && (
            <span className="dataset-chip">
              Dataset {metaQuery.data.dataset_version}
            </span>
          )}
          {session && (
            <button
              type="button"
              className="btn btn--secondary btn--compact"
              onClick={handleReset}
            >
              New Quiz
            </button>
          )}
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
            onNewQuiz={handleReset}
          />
        )}
      </main>

      <footer className="app-footer">
        <p className="attribution">{OPENJLPT_ATTRIBUTION}</p>
      </footer>
    </div>
  );
}
