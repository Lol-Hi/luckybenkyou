import type { QuizMode } from "@luckybenkyou/api-client";
import Constants from "expo-constants";
import { useEffect, useState } from "react";
import {
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import {
  MAX_QUIZ_COUNT,
  MIN_QUIZ_COUNT,
  clampQuizCount,
  normalizeApiBaseUrl,
} from "../src/lib/settings";
import { useSettings } from "../src/lib/settingsContext";
import { getThemeColors } from "../src/theme/colors";

const OPENJLPT_ATTRIBUTION =
  "Contains data from OpenJLPT (CC BY-SA 4.0), which uses JMdict and KANJIDIC2 (EDRDG), Jonathan Waller's JLPT lists, and Tatoeba.";

export default function SettingsScreen() {
  const colorScheme = useColorScheme();
  const colors = getThemeColors(colorScheme);
  const { settings, updateSettings, resetSettings } = useSettings();

  const [apiUrlInput, setApiUrlInput] = useState(settings.apiBaseUrl);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setApiUrlInput(settings.apiBaseUrl);
  }, [settings.apiBaseUrl]);

  const appVersion = Constants.expoConfig?.version ?? "0.1.0";

  async function handleSaveApiUrl() {
    const normalized = normalizeApiBaseUrl(apiUrlInput);
    await updateSettings({ apiBaseUrl: normalized });
    setApiUrlInput(normalized);
    setSavedNotice(`Saved API URL: ${normalized}`);
  }

  async function handleSelectMode(mode: QuizMode) {
    await updateSettings({ defaultMode: mode });
    setSavedNotice(null);
  }

  async function handleCountStep(delta: number) {
    const nextCount = clampQuizCount(settings.defaultCount + delta);
    await updateSettings({ defaultCount: nextCount });
    setSavedNotice(null);
  }

  async function handleResetDefaults() {
    const defaults = await resetSettings();
    setApiUrlInput(defaults.apiBaseUrl);
    setSavedNotice("Settings restored to defaults.");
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
              onChangeText={(value) => {
                setSavedNotice(null);
                setApiUrlInput(value);
              }}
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
              onPress={() => {
                void handleSaveApiUrl();
              }}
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
            {(
              [
                { value: "multiple_choice", label: "Multiple choice" },
                { value: "typed", label: "Typed input" },
              ] as const
            ).map((option) => {
              const selected = settings.defaultMode === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    void handleSelectMode(option.value);
                  }}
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
                    {option.label}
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
              onPress={() => {
                void handleCountStep(-1);
              }}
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
              onPress={() => {
                void handleCountStep(1);
              }}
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
              Show Furigana
            </Text>
            <Text style={{ fontSize: 13, color: colors.secondaryText }}>
              Display kana readings above kanji in quiz sentences
            </Text>
          </View>
          <Switch
            accessibilityLabel="Show Furigana"
            value={settings.showFurigana}
            onValueChange={(value) => {
              void updateSettings({ showFurigana: value });
            }}
          />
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
              Offline Demo Mode
            </Text>
            <Text style={{ fontSize: 13, color: colors.secondaryText }}>
              Use built-in sample N5 items without a running API server
            </Text>
          </View>
          <Switch
            accessibilityLabel="Offline Demo Mode"
            value={settings.offlineDemoMode}
            onValueChange={(value) => {
              void updateSettings({ offlineDemoMode: value });
            }}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void handleResetDefaults();
          }}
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
    </ScrollView>
  );
}
