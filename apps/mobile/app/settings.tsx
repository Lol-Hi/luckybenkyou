import { OPENJLPT_ATTRIBUTION } from "@luckybenkyou/quiz-core";
import {
  SKETCH_COLORS,
  SKETCH_SEEDS,
  SKETCH_STROKE,
  SKETCH_TYPOGRAPHY,
  generateSketchRect,
} from "@luckybenkyou/sketch-kit";
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SketchButton } from "../src/components/sketch/SketchButton";
import { SketchIconButton } from "../src/components/sketch/SketchIconButton";
import {
  SketchSvgBox,
  type SketchBoxSize,
} from "../src/components/sketch/SketchSvgBox";
import { SketchSwitch } from "../src/components/sketch/SketchSwitch";
import { normalizeApiBaseUrl } from "../src/lib/settings";
import { useSettings } from "../src/lib/settingsContext";

function SettingRow({
  label,
  control,
}: {
  readonly label: string;
  readonly control: React.ReactNode;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
      }}
    >
      <Text
        style={{
          flex: 1,
          fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
          fontSize: 18,
          color: SKETCH_COLORS.ink,
        }}
      >
        {label}
      </Text>
      {control}
    </View>
  );
}

/**
 * Transparent-modal Settings pop-up (`/settings`) styled as a green-bordered
 * `#ebfbee` card over the ruled notebook, featuring `Show Furigana`, disabled
 * `Language`, a compact `Connection` section, and OpenJLPT + GitHub attribution.
 *
 * @returns Settings modal screen element.
 */
export default function SettingsScreen() {
  const router = useRouter();
  const { settings, updateSettings, resetSettings } = useSettings();

  const [draftApiUrl, setDraftApiUrl] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const apiUrlInput = draftApiUrl ?? settings.apiBaseUrl;

  const buildPanelPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: SKETCH_COLORS.greenStroke,
        fill: SKETCH_COLORS.greenSurface,
        fillStyle: "solid",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: true,
        seed: SKETCH_SEEDS.card,
      }),
    [],
  );

  const buildInputPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: SKETCH_COLORS.purpleStroke,
        fill: SKETCH_COLORS.paperBg,
        fillStyle: "solid",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: false,
        seed: SKETCH_SEEDS.dropdown,
      }),
    [],
  );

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
      setSavedNotice(`Saved: ${normalized}`);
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
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{
        flex: 1,
        backgroundColor: "rgba(30, 30, 30, 0.25)",
        justifyContent: "center",
        paddingHorizontal: 20,
        paddingVertical: 32,
      }}
    >
      <Pressable
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
        }}
        accessibilityLabel="Dismiss settings"
        onPress={() => router.back()}
      />

      <SketchSvgBox
        buildPaths={buildPanelPaths}
        style={{
          maxHeight: "90%",
          padding: 18,
        }}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 16 }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Text
              style={{
                fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                fontSize: 22,
                color: SKETCH_COLORS.ink,
              }}
            >
              Settings
            </Text>
            <SketchIconButton
              kind="close"
              accessibilityLabel="Close Settings"
              onPress={() => router.back()}
            />
          </View>

          <SettingRow
            label="Show Furigana"
            control={
              <SketchSwitch
                value={settings.showFurigana}
                onValueChange={handleToggleFurigana}
                onLabel="ON"
                offLabel="OFF"
                accessibilityLabel="Show Furigana"
              />
            }
          />

          <SettingRow
            label="Language"
            control={
              <SketchSwitch
                value={false}
                onValueChange={() => {}}
                disabled
                onLabel="日"
                offLabel="EN"
                accessibilityLabel="Language"
              />
            }
          />

          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: SKETCH_COLORS.greenStroke,
              paddingTop: 12,
              gap: 12,
            }}
          >
            <Text
              style={{
                fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                fontSize: 17,
                color: SKETCH_COLORS.greenStroke,
              }}
            >
              Connection
            </Text>

            <SettingRow
              label="Offline Demo Mode"
              control={
                <SketchSwitch
                  value={settings.offlineDemoMode}
                  onValueChange={handleToggleOfflineDemo}
                  onLabel="ON"
                  offLabel="OFF"
                  accessibilityLabel="Offline Demo Mode"
                />
              }
            />

            <View style={{ gap: 6 }}>
              <Text
                style={{
                  fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                  fontSize: 15,
                  color: SKETCH_COLORS.ink,
                }}
              >
                API Base URL
              </Text>
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                <SketchSvgBox
                  buildPaths={buildInputPaths}
                  style={{ flex: 1, minHeight: 42, justifyContent: "center" }}
                >
                  <TextInput
                    accessibilityLabel="API Base URL"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    value={apiUrlInput}
                    onChangeText={(value) => {
                      setSavedNotice(null);
                      setDraftApiUrl(value);
                    }}
                    placeholder="http://localhost:8080"
                    placeholderTextColor={SKETCH_COLORS.disabledText}
                    style={{
                      fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                      fontSize: 15,
                      color: SKETCH_COLORS.ink,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                    }}
                  />
                </SketchSvgBox>

                <SketchButton
                  label="Save"
                  variant="primary"
                  onPress={handleSaveApiUrl}
                />
              </View>
            </View>

            {saveError && (
              <Text
                selectable
                style={{
                  fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                  fontSize: 13,
                  color: SKETCH_COLORS.redStroke,
                }}
              >
                {saveError}
              </Text>
            )}

            {savedNotice && (
              <Text
                selectable
                style={{
                  fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                  fontSize: 13,
                  color: SKETCH_COLORS.greenStroke,
                }}
              >
                {savedNotice}
              </Text>
            )}

            <SketchButton
              label="Reset to Defaults"
              variant="secondary"
              onPress={handleResetDefaults}
            />
          </View>

          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: SKETCH_COLORS.greenStroke,
              paddingTop: 12,
              gap: 6,
            }}
          >
            <Text
              selectable
              style={{
                fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                fontSize: 12,
                lineHeight: 17,
                color: SKETCH_COLORS.ink,
              }}
            >
              {OPENJLPT_ATTRIBUTION}
            </Text>
            <Text
              selectable
              style={{
                fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                fontSize: 13,
                color: SKETCH_COLORS.disabledText,
              }}
            >
              Created by Lol-Hi · github.com/Lol-Hi/luckybenkyou
            </Text>
          </View>
        </ScrollView>
      </SketchSvgBox>
    </KeyboardAvoidingView>
  );
}
