import createClient, { type ClientOptions } from "openapi-fetch";
import type { components, paths } from "./gen/schema.js";

/** JLPT proficiency level supported by the quiz API. */
export type JLPTLevel = components["schemas"]["JLPTLevel"];
/** Question focus type (`particle` or `form`). */
export type QuizType = components["schemas"]["QuizType"];
/** Answer input mode (`multiple_choice` or `typed`). */
export type QuizMode = components["schemas"]["QuizMode"];
/** Service health check payload returned by `/v1/health`. */
export type HealthResponse = components["schemas"]["HealthResponse"];
/** Available levels, topics, quiz types, modes, and dataset version from `/v1/meta`. */
export type MetaResponse = components["schemas"]["MetaResponse"];
/** Request body parameters for generating a new quiz session. */
export type CreateQuizRequest = components["schemas"]["CreateQuizRequest"];
/** Generated quiz payload containing metadata and ordered question items. */
export type Quiz = components["schemas"]["Quiz"];
/** Single quiz question containing sentence segments and target blanks. */
export type QuizItem = components["schemas"]["QuizItem"];
/** Sentence token representing plain text, ruby-annotated text, or a blank slot. */
export type Segment = components["schemas"]["Segment"];
/** Single text run with an optional furigana reading above kanji. */
export type RubySegment = components["schemas"]["RubySegment"];
/** Selectable answer option with surface form and kana reading. */
export type Choice = components["schemas"]["Choice"];
/** Grammar hint showing the dictionary form and target conjugation label. */
export type BlankHint = components["schemas"]["BlankHint"];
/** Target blank within a quiz item, including expected answer and optional choices. */
export type Blank = components["schemas"]["Blank"];
/** Structured error payload returned on failed API requests. */
export type ProblemDetails = components["schemas"]["ProblemDetails"];

/**
 * Error thrown when the Quiz API returns a non-OK HTTP status or error payload.
 */
export class QuizApiError extends Error {
  /** HTTP status code returned by the API response. */
  readonly status: number;
  /** Optional structured problem details parsed from the error response. */
  readonly problem?: ProblemDetails;

  /**
   * Creates a `QuizApiError` from an HTTP status and optional problem details.
   *
   * @param status - HTTP status code returned by the response.
   * @param message - Human-readable summary of the failure.
   * @param problem - Optional structured error payload from the API.
   */
  constructor(status: number, message: string, problem?: ProblemDetails) {
    super(message);
    this.name = "QuizApiError";
    this.status = status;
    this.problem = problem;
  }
}

/**
 * Typed client interface for the LuckyBenkyou Quiz REST API.
 */
export interface QuizApiClient {
  /** Fetches service health status from `GET /v1/health`. */
  getHealth: () => Promise<HealthResponse>;
  /** Fetches quiz configuration metadata and dataset version from `GET /v1/meta`. */
  getMeta: () => Promise<MetaResponse>;
  /** Generates a new quiz session via `POST /v1/quizzes`. */
  createQuiz: (request: CreateQuizRequest) => Promise<Quiz>;
}

type FetchFn = NonNullable<ClientOptions["fetch"]>;

/**
 * Optional configuration for {@link createQuizApiClient}.
 */
export interface CreateQuizApiClientOptions {
  /** Custom Fetch implementation used instead of `globalThis.fetch`. */
  fetch?: FetchFn;
}

function hasFetchProperty(obj: object): obj is { readonly fetch: unknown } {
  return "fetch" in obj;
}

function isFetchFn(value: unknown): value is FetchFn {
  return typeof value === "function";
}

/**
 * Resolves `globalThis.fetch` dynamically so test mocks or polyfills installed
 * after module load are picked up.
 *
 * @returns The runtime `fetch` function.
 * @throws Error if `globalThis.fetch` is missing or not a function.
 */
function resolveGlobalFetch(): FetchFn {
  const root: object = globalThis;
  if (!hasFetchProperty(root) || !isFetchFn(root.fetch)) {
    throw new Error("globalThis.fetch is not available in this runtime.");
  }
  return root.fetch;
}

/**
 * Converts an HTTP error response and optional `ProblemDetails` payload into a
 * `QuizApiError`, preferring `problem.detail`, then `problem.title`, then status text.
 *
 * @param status - HTTP status code from the response.
 * @param statusText - HTTP status reason phrase from the response.
 * @param problem - Optional RFC problem details parsed from the response body.
 * @returns A populated `QuizApiError` instance.
 */
function toApiError(
  status: number,
  statusText: string,
  problem?: ProblemDetails,
): QuizApiError {
  const message =
    problem?.detail ??
    problem?.title ??
    (statusText ? `Request failed with status ${status}: ${statusText}` : `Request failed with status ${status}`);
  return new QuizApiError(status, message, problem);
}

/**
 * Unwraps an `openapi-fetch` response, throwing `QuizApiError` if the response
 * failed, returned an error payload, or omitted `data`.
 *
 * @typeParam T - Expected response data type.
 * @param result - Raw response envelope from `openapi-fetch`.
 * @returns The unwrapped response data.
 * @throws {@link QuizApiError} when the request fails or returns an error payload.
 */
function unwrapResponse<T>(result: {
  data?: T;
  error?: ProblemDetails;
  response: { ok: boolean; status: number; statusText: string };
}): T {
  const { data, error, response } = result;
  if (!response.ok || error !== undefined || data === undefined) {
    throw toApiError(response.status, response.statusText, error);
  }
  return data;
}

/**
 * Creates a typed client for the LuckyBenkyou Quiz REST API.
 *
 * @param baseUrl - Base URL prepended to API paths; defaults to `""` for relative requests.
 * @param options - Optional client configuration such as a custom `fetch` implementation.
 * @returns A {@link QuizApiClient} bound to the configured base URL and transport.
 */
export function createQuizApiClient(
  baseUrl = "",
  options?: CreateQuizApiClientOptions,
): QuizApiClient {
  const fetchImpl: FetchFn =
    options?.fetch ?? ((request) => resolveGlobalFetch()(request));

  const client = createClient<paths>({
    baseUrl,
    fetch: fetchImpl,
  });

  return {
    async getHealth(): Promise<HealthResponse> {
      return unwrapResponse(await client.GET("/v1/health"));
    },

    async getMeta(): Promise<MetaResponse> {
      return unwrapResponse(await client.GET("/v1/meta"));
    },

    async createQuiz(request: CreateQuizRequest): Promise<Quiz> {
      return unwrapResponse(
        await client.POST("/v1/quizzes", {
          body: request,
        }),
      );
    },
  };
}
