import { createQuizApiClient } from "@luckybenkyou/api-client";

const DEFAULT_BASE_URL =
  typeof window !== "undefined" && window.location.origin !== "null"
    ? window.location.origin
    : "http://localhost";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || DEFAULT_BASE_URL;

/** Shared Quiz API client configured from `VITE_API_BASE_URL` or `window.location.origin`. */
export const quizApi = createQuizApiClient(API_BASE_URL);
