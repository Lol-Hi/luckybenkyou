import type { Quiz } from "@luckybenkyou/api-client";
import {
  createQuizSession,
  nextQuestion,
  submitAnswer,
  type QuizSessionState,
} from "@luckybenkyou/quiz-core";
import React, { createContext, use, useCallback, useState } from "react";

interface QuizStoreContextValue {
  readonly session: QuizSessionState | null;
  readonly startQuiz: (quiz: Quiz) => void;
  readonly submitCurrentAnswer: (answer: string, blankId?: string) => void;
  readonly advanceQuestion: () => void;
  readonly resetQuiz: () => void;
}

const QuizStoreContext = createContext<QuizStoreContextValue | null>(null);

export function QuizProvider({ children }: { readonly children: React.ReactNode }) {
  const [session, setSession] = useState<QuizSessionState | null>(null);

  const startQuiz = useCallback((quiz: Quiz) => {
    setSession(createQuizSession(quiz));
  }, []);

  const submitCurrentAnswer = useCallback((answer: string, blankId?: string) => {
    setSession((prev) => (prev ? submitAnswer(prev, answer, blankId) : prev));
  }, []);

  const advanceQuestion = useCallback(() => {
    setSession((prev) => (prev ? nextQuestion(prev) : prev));
  }, []);

  const resetQuiz = useCallback(() => {
    setSession(null);
  }, []);

  return React.createElement(
    QuizStoreContext.Provider,
    {
      value: {
        session,
        startQuiz,
        submitCurrentAnswer,
        advanceQuestion,
        resetQuiz,
      },
    },
    children,
  );
}

export function useQuizStore(): QuizStoreContextValue {
  const value = use(QuizStoreContext);
  if (!value) {
    throw new Error("useQuizStore must be used within a QuizProvider.");
  }
  return value;
}
