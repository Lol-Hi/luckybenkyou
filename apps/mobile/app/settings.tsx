import type { QuizMode } from "@luckybenkyou/api-client";
import {
  MAX_QUIZ_COUNT,
  MIN_QUIZ_COUNT,
  OPENJLPT_ATTRIBUTION,
  QUIZ_MODE_LABELS,
} from "@luckybenkyou/quiz-core";
import Constants from "expo-constants";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import { SettingToggleRow } from "../src/components/SettingToggleRow";
import {
  clampQuizCount,
  normalizeApiBaseUrl,
  type AppSettings,
} from "../src/lib/settings";
import { useSettings } from "../src/lib/settingsContext";
import { getThemeColors, type ThemeColors } from "../src/theme/colors";

const MODE_OPTIONS: readonly QuizMode[] = ["multiple_choice", "typed"];

/**
 * Settings card for editing the API base URL, default answer mode, default
 * question count, furigana visibility, offline demo mode, and resetting defaults.
 *
 * @param props - Current settings, draft URL state, feedback notices, and change handlers.
 * @returns Connection and quiz defaults card.
 */
function ConnectionDefaultsCard({
  settings,
  apiUrlInput,
  savedNotice,
  saveError,
  colors,
  onChangeApiUrl,
  onSaveApiUrl,
  onSelectMode,
  onCountStep,
  onToggleFurigana,
  onToggleOfflineDemo,
  onResetDefaults,
}: {
  readonly settings: AppSettings;
  readonly apiUrlInput: string;
  readonly savedNotice: string | null;
  readonly saveError: string | null;
  readonly colors: ThemeColors;
  readonly onChangeApiUrl: (value: string) => void;
  readonly onSaveApiUrl: () => void;
  readonly onSelectMode: (mode: QuizMode) => void;
  readonly onCountStep: (delta: number) => void;
  readonly onToggleFurigana: (value: boolean) => void;
  readonly onToggleOfflineDemo: (value: boolean) => void;
  readonly onResetDefaults: () => void;
}) {
  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderRadius: 14,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: colors.border,
        padding: 16,
        gap: 16,
      }}
    >
      <Text style={{ fontSize: 18, fontWeight: "700", color: colors.text }}>
        Connection & Quiz Defaults
      </Text>

      {saveError && (
        <View
          style={{
            padding: 12,
            borderRadius: 10,
            borderCurve: "continuous",
            backgroundColor: colors.errorSubtle,
            borderWidth: 1,
            borderColor: colors.error,
          }}
        >
          <Text selectable style={{ fontSize: 13, color: colors.error, fontWeight: "500" }}>
            {saveError}
          </Text>
        </View>
      )}

      <View style={{ gap: 8 }}>
        <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
          API Base URL
        </Text>
        <Text style={{ fontSize: 13, color: colors.secondaryText }}>
          Use http://localhost:8080 on iOS Simulator, http://10.0.2.2:8080 on Android
          Emulator, or your machine LAN IP on a physical device.
        </Text>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <TextInput
            accessibilityLabel="API Base URL"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            value={apiUrlInput}
            onChangeText={onChangeApiUrl}
            placeholder="http://localhost:8080"
            placeholderTextColor={colors.secondaryText}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 10,
              borderCurve: "continuous",
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.secondarySurface,
              color: colors.text,
              paddingHorizontal: 12,
              fontSize: 15,
            }}
          />
          <Pressable
            accessibilityRole="button"
            onPress={onSaveApiUrl}
            style={({ pressed }) => ({
              minHeight: 44,
              paddingHorizontal: 16,
              borderRadius: 10,
              borderCurve: "continuous",
              backgroundColor: colors.primary,
              justifyContent: "center",
              alignItems: "center",
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ color: colors.primaryText, fontWeight: "600", fontSize: 14 }}>
              Save
            </Text>
          </Pressable>
        </View>
        {savedNotice && (
          <Text selectable style={{ fontSize: 13, color: colors.success, fontWeight: "500" }}>
            {savedNotice}
          </Text>
        )}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
          Default Answer Mode
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {MODE_OPTIONS.map((mode) => {
            const selected = settings.defaultMode === mode;
            return (
              <Pressable
                key={mode}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => onSelectMode(mode)}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                  borderRadius: 10,
                  borderCurve: "continuous",
                  borderWidth: 1,
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: selected
                    ? colors.primarySubtle
                    : colors.secondarySurface,
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: "600",
                    color: selected ? colors.primary : colors.text,
                  }}
                >
                  {QUIZ_MODE_LABELS[mode]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
            Default Question Count
          </Text>
          <Text style={{ fontSize: 13, color: colors.secondaryText }}>
            Between {MIN_QUIZ_COUNT} and {MAX_QUIZ_COUNT}
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Decrease default count"
            onPress={() => onCountStep(-1)}
            style={{
              width: 38,
              height: 38,
              borderRadius: 8,
              borderCurve: "continuous",
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.secondarySurface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontSize: 18, fontWeight: "600", color: colors.text }}>
              −
            </Text>
          </Pressable>

          <Text
            style={{
              minWidth: 28,
              textAlign: "center",
              fontSize: 16,
              fontWeight: "700",
              color: colors.text,
              fontVariant: ["tabular-nums"],
            }}
          >
            {settings.defaultCount}
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Increase default count"
            onPress={() => onCountStep(1)}
            style={{
              width: 38,
              height: 38,
              borderRadius: 8,
              borderCurve: "continuous",
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.secondarySurface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontSize: 18, fontWeight: "600", color: colors.text }}>
              +
            </Text>
          </Pressable>
        </View>
      </View>

      <SettingToggleRow
        title="Show Furigana"
        description="Display kana readings above kanji in quiz sentences"
        value={settings.showFurigana}
        onValueChange={onToggleFurigana}
        colors={colors}
      />

      <SettingToggleRow
        title="Offline Demo Mode"
        description="Use built-in sample N5 items without a running API server"
        value={settings.offlineDemoMode}
        onValueChange={onToggleOfflineDemo}
        colors={colors}
      />

      <Pressable
        accessibilityRole="button"
        onPress={onResetDefaults}
        style={({ pressed }) => ({
          paddingVertical: 11,
          borderRadius: 10,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.secondarySurface,
          alignItems: "center",
          opacity: pressed ? 0.75 : 1,
        })}
      >
        <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
          Reset to Defaults
        </Text>
      </Pressable>
    </View>
  );
}

/**
 * Displays the app version and required `OPENJLPT_ATTRIBUTION` notice.
 *
 * @param props - Resolved app version string and theme colors.
 * @returns About and attribution card.
 */
function AboutCard({
  appVersion,
  colors,
}: {
  readonly appVersion: string;
  readonly colors: ThemeColors;
}) {
  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderRadius: 14,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: colors.border,
        padding: 16,
        gap: 10,
      }}
    >
      <Text style={{ fontSize: 18, fontWeight: "700", color: colors.text }}>
        About & Attribution
      </Text>
      <Text style={{ fontSize: 14, color: colors.secondaryText }}>
        LuckyBenkyou Mobile v{appVersion}
      </Text>
      <Text selectable style={{ fontSize: 14, lineHeight: 20, color: colors.text }}>
        {OPENJLPT_ATTRIBUTION}
      </Text>
    </View>
  );
}

/**
 * Settings screen (`/settings`). Allows configuring API connectivity, default
 * quiz preferences, offline demo mode, and viewing OpenJLPT attribution.
 *
 * @returns Settings screen element.
 */
export default function SettingsScreen() {
  const colorScheme = useColorScheme();
  const colors = getThemeColors(colorScheme);
  const { settings, updateSettings, resetSettings } = useSettings();

  const [draftApiUrl, setDraftApiUrl] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const apiUrlInput = draftApiUrl ?? settings.apiBaseUrl;
  const appVersion = Constants.expoConfig?.version ?? "0.1.0";

  /**
   * Executes an async settings persistence action while clearing prior errors
   * and surfacing a user-friendly failure message if storage writes reject.
   *
   * @param actionLabel - Short verb phrase describing the action for logs and error text.
   * @param action - Async persistence operation to execute.
   */
  async function runPersistenceAction(
    actionLabel: string,
    action: () => Promise<void>,
  ): Promise<void> {
    setSaveError(null);
    try {
      await action();
    } catch (error: unknown) {
      console.warn(`Settings action "${actionLabel}" failed:`, error);
      setSaveError(`Could not ${actionLabel}. Please try again.`);
    }
  }

  function handleSaveApiUrl() {
    void runPersistenceAction("save API URL", async () => {
      const normalized = normalizeApiBaseUrl(apiUrlInput);
      await updateSettings({ apiBaseUrl: normalized });
      setDraftApiUrl(null);
      setSavedNotice(`Saved API URL: ${normalized}`);
    });
  }

  function handleSelectMode(mode: QuizMode) {
    void runPersistenceAction("update default mode", async () => {
      await updateSettings({ defaultMode: mode });
      setSavedNotice(null);
    });
  }

  function handleCountStep(delta: number) {
    void runPersistenceAction("update default question count", async () => {
      const nextCount = clampQuizCount(settings.defaultCount + delta);
      await updateSettings({ defaultCount: nextCount });
      setSavedNotice(null);
    });
  }

  function handleToggleFurigana(value: boolean) {
    void runPersistenceAction("update furigana preference", async () => {
      await updateSettings({ showFurigana: value });
    });
  }

  function handleToggleOfflineDemo(value: boolean) {
    void runPersistenceAction("update offline demo mode", async () => {
      await updateSettings({ offlineDemoMode: value });
    });
  }

  function handleResetDefaults() {
    void runPersistenceAction("reset settings to defaults", async () => {
      await resetSettings();
      setDraftApiUrl(null);
      setSavedNotice("Settings restored to defaults.");
    });
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: 16,
        gap: 16,
        paddingBottom: 32,
      }}
    >
      <ConnectionDefaultsCard
        settings={settings}
        apiUrlInput={apiUrlInput}
        savedNotice={savedNotice}
        saveError={saveError}
        colors={colors}
        onChangeApiUrl={(value) => {
          setSavedNotice(null);
          setDraftApiUrl(value);
        }}
        onSaveApiUrl={handleSaveApiUrl}
        onSelectMode={handleSelectMode}
        onCountStep={handleCountStep}
        onToggleFurigana={handleToggleFurigana}
        onToggleOfflineDemo={handleToggleOfflineDemo}
        onResetDefaults={handleResetDefaults}
      />

      <AboutCard appVersion={appVersion} colors={colors} />
    </ScrollView>
  );
}
