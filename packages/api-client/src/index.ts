import createClient, { type ClientOptions } from "openapi-fetch";
import type { components, paths } from "./gen/schema.js";

export type JLPTLevel = components["schemas"]["JLPTLevel"];
export type QuizType = components["schemas"]["QuizType"];
export type QuizMode = components["schemas"]["QuizMode"];
export type HealthResponse = components["schemas"]["HealthResponse"];
export type MetaResponse = components["schemas"]["MetaResponse"];
export type CreateQuizRequest = components["schemas"]["CreateQuizRequest"];
export type Quiz = components["schemas"]["Quiz"];
export type QuizItem = components["schemas"]["QuizItem"];
export type Segment = components["schemas"]["Segment"];
export type Choice = components["schemas"]["Choice"];
export type BlankHint = components["schemas"]["BlankHint"];
export type Blank = components["schemas"]["Blank"];
export type ProblemDetails = components["schemas"]["ProblemDetails"];

export class QuizApiError extends Error {
  readonly status: number;
  readonly problem?: ProblemDetails;

  constructor(status: number, message: string, problem?: ProblemDetails) {
    super(message);
    this.name = "QuizApiError";
    this.status = status;
    this.problem = problem;
  }
}

export interface QuizApiClient {
  getHealth: () => Promise<HealthResponse>;
  getMeta: () => Promise<MetaResponse>;
  createQuiz: (request: CreateQuizRequest) => Promise<Quiz>;
}

type FetchFn = NonNullable<ClientOptions["fetch"]>;

export interface CreateQuizApiClientOptions {
  fetch?: FetchFn;
}

function hasFetchProperty(obj: object): obj is { readonly fetch: unknown } {
  return "fetch" in obj;
}

function isFetchFn(value: unknown): value is FetchFn {
  return typeof value === "function";
}

function resolveGlobalFetch(): FetchFn {
  const root: object = globalThis;
  if (!hasFetchProperty(root) || !isFetchFn(root.fetch)) {
    throw new Error("globalThis.fetch is not available in this runtime.");
  }
  return root.fetch;
}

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
