import { describe, expect, it } from "vitest";
import {
  DEFAULT_API_BASE_URL,
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  loadSettings,
  normalizeApiBaseUrl,
  saveSettings,
  type SettingsStorage,
} from "../lib/settings";

function createMemoryStorage(initial: Record<string, string> = {}): SettingsStorage {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    async getItem(key: string): Promise<string | null> {
      return store.get(key) ?? null;
    },
    async setItem(key: string, value: string): Promise<void> {
      store.set(key, value);
    },
  };
}

describe("settings", () => {
  it("normalizes API base URLs consistently", () => {
    expect(normalizeApiBaseUrl("  http://localhost:8080///  ")).toBe(
      "http://localhost:8080",
    );
    expect(normalizeApiBaseUrl("https://quiz.luckybenkyou.dev/api/")).toBe(
      "https://quiz.luckybenkyou.dev/api",
    );
    expect(normalizeApiBaseUrl("192.168.1.25:8080")).toBe(
      "http://192.168.1.25:8080",
    );
    expect(normalizeApiBaseUrl("   ")).toBe(DEFAULT_API_BASE_URL);
    expect(normalizeApiBaseUrl("ftp://example.com")).toBe(DEFAULT_API_BASE_URL);
  });

  it("returns default settings when storage is empty", async () => {
    const storage = createMemoryStorage();
    await expect(loadSettings(storage)).resolves.toEqual(DEFAULT_SETTINGS);
  });

  it("falls back to defaults on corrupt or non-object JSON", async () => {
    const corrupt = createMemoryStorage({
      [SETTINGS_STORAGE_KEY]: "{not valid json",
    });
    await expect(loadSettings(corrupt)).resolves.toEqual(DEFAULT_SETTINGS);

    const arrayPayload = createMemoryStorage({
      [SETTINGS_STORAGE_KEY]: JSON.stringify(["bad"]),
    });
    await expect(loadSettings(arrayPayload)).resolves.toEqual(DEFAULT_SETTINGS);
  });

  it("sanitizes, saves, and loads persisted settings", async () => {
    const storage = createMemoryStorage();

    const saved = await saveSettings(
      {
        apiBaseUrl: "10.0.2.2:8080/",
        defaultMode: "typed",
        defaultCount: 99,
        showFurigana: false,
        offlineDemoMode: true,
      },
      storage,
    );

    expect(saved).toEqual({
      apiBaseUrl: "http://10.0.2.2:8080",
      defaultMode: "typed",
      defaultCount: 15,
      showFurigana: false,
      offlineDemoMode: true,
    });

    await expect(loadSettings(storage)).resolves.toEqual(saved);
  });

  it("clamps low counts and falls back on invalid field types", async () => {
    const storage = createMemoryStorage({
      [SETTINGS_STORAGE_KEY]: JSON.stringify({
        apiBaseUrl: 123,
        defaultMode: "unknown",
        defaultCount: 0,
        showFurigana: "yes",
        offlineDemoMode: true,
      }),
    });

    await expect(loadSettings(storage)).resolves.toEqual({
      apiBaseUrl: DEFAULT_API_BASE_URL,
      defaultMode: "multiple_choice",
      defaultCount: 2,
      showFurigana: true,
      offlineDemoMode: true,
    });
  });
});
