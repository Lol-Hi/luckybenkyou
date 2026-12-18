import type { QuizMode } from "@luckybenkyou/api-client";
import { MAX_QUIZ_COUNT, MIN_QUIZ_COUNT } from "@luckybenkyou/quiz-core";
import AsyncStorage from "@react-native-async-storage/async-storage";

/** AsyncStorage key under which serialized mobile settings are persisted. */
export const SETTINGS_STORAGE_KEY = "luckybenkyou.settings.v1";

/** Default Go API base URL used when no valid custom URL is configured. */
export const DEFAULT_API_BASE_URL = "http://localhost:8080";

/**
 * Persisted user preferences for API connectivity and quiz defaults.
 */
export interface AppSettings {
  /** Base URL of the LuckyBenkyou Go API server. */
  readonly apiBaseUrl: string;
  /** Default answer mode preselected on the quiz setup screen. */
  readonly defaultMode: QuizMode;
  /** Default number of questions prefilled on the quiz setup screen. */
  readonly defaultCount: number;
  /** Whether furigana readings are displayed above kanji in sentences. */
  readonly showFurigana: boolean;
  /** Whether to use built-in offline N5 mock items instead of the live API. */
  readonly offlineDemoMode: boolean;
}

/**
 * Baseline settings used on first launch or when stored settings cannot be read.
 */
export const DEFAULT_SETTINGS: AppSettings = {
  apiBaseUrl: DEFAULT_API_BASE_URL,
  defaultMode: "multiple_choice",
  defaultCount: 5,
  showFurigana: true,
  offlineDemoMode: false,
};

/**
 * Minimal async key-value storage contract, injectable for unit tests.
 */
export interface SettingsStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

const asyncStorageAdapter: SettingsStorage = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
};

/**
 * Normalizes a user-supplied API base URL by trimming whitespace, prepending
 * `http://` when no scheme is present, validating an `http:` or `https:`
 * protocol, and stripping trailing slashes.
 *
 * @param raw - Raw URL string entered by the user or read from storage.
 * @returns Normalized base URL, or `DEFAULT_API_BASE_URL` when empty or invalid.
 */
export function normalizeApiBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return DEFAULT_API_BASE_URL;
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed);
  const withScheme = hasScheme ? trimmed : `http://${trimmed}`;

  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return DEFAULT_API_BASE_URL;
    }
    return withScheme.replace(/\/+$/, "");
  } catch {
    return DEFAULT_API_BASE_URL;
  }
}

/**
 * Truncates and clamps a question count to `[MIN_QUIZ_COUNT, MAX_QUIZ_COUNT]`.
 *
 * @param value - Candidate count value, typically from user input or storage.
 * @param fallback - Value returned when `value` is not a finite number.
 * @returns Integer count within the allowed quiz range, or `fallback`.
 */
export function clampQuizCount(value: unknown, fallback = DEFAULT_SETTINGS.defaultCount): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.trunc(value);
  if (rounded < MIN_QUIZ_COUNT) {
    return MIN_QUIZ_COUNT;
  }
  if (rounded > MAX_QUIZ_COUNT) {
    return MAX_QUIZ_COUNT;
  }
  return rounded;
}

/**
 * Type guard checking that an unknown parsed JSON value is a non-null, non-array object.
 *
 * @param value - Parsed value to inspect.
 * @returns `true` if `value` is a plain key-value record.
 */
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validates and normalizes an untrusted settings payload, filling invalid or
 * missing fields from `DEFAULT_SETTINGS`.
 *
 * @param raw - Untrusted value parsed from storage or constructed from edits.
 * @returns Sanitized `AppSettings` guaranteed to satisfy all field invariants.
 */
function sanitizeSettings(raw: unknown): AppSettings {
  if (!isPlainRecord(raw)) {
    return DEFAULT_SETTINGS;
  }

  const apiBaseUrl =
    typeof raw.apiBaseUrl === "string"
      ? normalizeApiBaseUrl(raw.apiBaseUrl)
      : DEFAULT_SETTINGS.apiBaseUrl;

  const defaultMode: QuizMode =
    raw.defaultMode === "multiple_choice" || raw.defaultMode === "typed"
      ? raw.defaultMode
      : DEFAULT_SETTINGS.defaultMode;

  const defaultCount = clampQuizCount(
    raw.defaultCount,
    DEFAULT_SETTINGS.defaultCount,
  );

  const showFurigana =
    typeof raw.showFurigana === "boolean"
      ? raw.showFurigana
      : DEFAULT_SETTINGS.showFurigana;

  const offlineDemoMode =
    typeof raw.offlineDemoMode === "boolean"
      ? raw.offlineDemoMode
      : DEFAULT_SETTINGS.offlineDemoMode;

  return {
    apiBaseUrl,
    defaultMode,
    defaultCount,
    showFurigana,
    offlineDemoMode,
  };
}

/**
 * Loads persisted settings from storage, sanitizing parsed fields and falling
 * back to `DEFAULT_SETTINGS` when unset, corrupt JSON, or if storage throws.
 *
 * @param storage - Key-value storage backend (defaults to AsyncStorage).
 * @returns Sanitized `AppSettings`, never rejecting on read or parse errors.
 */
export async function loadSettings(
  storage: SettingsStorage = asyncStorageAdapter,
): Promise<AppSettings> {
  try {
    const raw = await storage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_SETTINGS;
    }
    const parsed: unknown = JSON.parse(raw);
    return sanitizeSettings(parsed);
  } catch (error: unknown) {
    console.warn(
      `Failed to load settings from ${SETTINGS_STORAGE_KEY}; using defaults.`,
      error,
    );
    return DEFAULT_SETTINGS;
  }
}

/**
 * Sanitizes and persists settings to storage, returning the normalized object.
 * Propagates storage write errors to the caller.
 *
 * @param settings - Settings object to normalize and persist.
 * @param storage - Key-value storage backend (defaults to AsyncStorage).
 * @returns Normalized `AppSettings` that was written to storage.
 */
export async function saveSettings(
  settings: AppSettings,
  storage: SettingsStorage = asyncStorageAdapter,
): Promise<AppSettings> {
  const normalized = sanitizeSettings(settings);
  await storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}
