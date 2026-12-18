import type { QuizMode } from "@luckybenkyou/api-client";
import { MAX_QUIZ_COUNT, MIN_QUIZ_COUNT } from "@luckybenkyou/quiz-core";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const SETTINGS_STORAGE_KEY = "luckybenkyou.settings.v1";
export const DEFAULT_API_BASE_URL = "http://localhost:8080";

export interface AppSettings {
  readonly apiBaseUrl: string;
  readonly defaultMode: QuizMode;
  readonly defaultCount: number;
  readonly showFurigana: boolean;
  readonly offlineDemoMode: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  apiBaseUrl: DEFAULT_API_BASE_URL,
  defaultMode: "multiple_choice",
  defaultCount: 5,
  showFurigana: true,
  offlineDemoMode: false,
};

export interface SettingsStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

const asyncStorageAdapter: SettingsStorage = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
};

/**
 * Normalizes a user-supplied API base URL by trimming whitespace, ensuring an
 * http(s) scheme, and stripping trailing slashes. Falls back to the default URL
 * when the input is empty or invalid.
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

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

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
 * Loads persisted settings from storage, falling back safely to defaults when
 * unset or containing corrupt JSON.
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
 */
export async function saveSettings(
  settings: AppSettings,
  storage: SettingsStorage = asyncStorageAdapter,
): Promise<AppSettings> {
  const normalized = sanitizeSettings(settings);
  await storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}
