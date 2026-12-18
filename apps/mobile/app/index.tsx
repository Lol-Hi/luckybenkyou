import {
  createQuizApiClient,
  type CreateQuizRequest,
  type JLPTLevel,
  type MetaResponse,
  type Quiz,
  type QuizMode,
  type QuizType,
} from "@luckybenkyou/api-client";
import {
  MAX_QUIZ_COUNT,
  MIN_QUIZ_COUNT,
  QUIZ_MODE_LABELS,
  QUIZ_TYPE_LABELS,
  formatTopicLabel,
} from "@luckybenkyou/quiz-core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
  useColorScheme,
} from "react-native";
import { CountStepper } from "../src/components/CountStepper";
import { OptionChipGroup } from "../src/components/OptionChipGroup";
import { createMockQuiz, getMockMeta } from "../src/lib/mockApi";
import { useQuizStore } from "../src/lib/quizStore";
import { clampQuizCount, type AppSettings } from "../src/lib/settings";
import { useSettings } from "../src/lib/settingsContext";
import { getThemeColors, type ThemeColors } from "../src/theme/colors";

/**
 * Minimal API client contract satisfied by both the live HTTP client and the
 * offline mock adapter.
 */
interface QuizClient {
  getMeta: () => Promise<MetaResponse>;
  createQuiz: (request: CreateQuizRequest) => Promise<Quiz>;
}

/**
 * Selects either the offline N5 mock adapter or the live HTTP API client
 * based on `settings.offlineDemoMode`.
 *
 * @param settings - Current persisted app settings.
 * @returns Client implementing `getMeta` and `createQuiz`.
 */
function resolveQuizClient(settings: AppSettings): QuizClient {
  if (settings.offlineDemoMode) {
    return {
      getMeta: async () => getMockMeta(),
      createQuiz: async (request) => createMockQuiz(request),
    };
  }
  return createQuizApiClient(settings.apiBaseUrl);
}

/**
 * Top header showing the app title, active API target or offline mode badge,
 * and a navigation button to `/settings`.
 *
 * @param props - Active settings and theme colors.
 * @returns Header row element.
 */
function SetupHeader({
  settings,
  colors,
}: {
  readonly settings: AppSettings;
  readonly colors: ThemeColors;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 12,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={{
            fontSize: 24,
            fontWeight: "700",
            color: colors.text,
          }}
        >
          LuckyBenkyou
        </Text>
        <Text style={{ fontSize: 14, color: colors.secondaryText }}>
          日本語文法クイズ •{" "}
          {settings.offlineDemoMode ? "Offline Demo Mode" : settings.apiBaseUrl}
        </Text>
      </View>

      <Link href="/settings" asChild>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Settings"
          style={({ pressed }) => ({
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: 10,
            borderCurve: "continuous",
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text style={{ fontSize: 14, fontWeight: "600", color: colors.primary }}>
            Settings
          </Text>
        </Pressable>
      </Link>
    </View>
  );
}

/**
 * Shared scroll wrapper for the setup screen that renders `SetupHeader` above
 * loading, error, or configuration content.
 *
 * @param props - Active settings, theme colors, and body content.
 * @returns Scrollable setup container.
 */
function SetupScrollContainer({
  settings,
  colors,
  children,
}: {
  readonly settings: AppSettings;
  readonly colors: ThemeColors;
  readonly children: ReactNode;
}) {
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
      <SetupHeader settings={settings} colors={colors} />
      {children}
    </ScrollView>
  );
}

/**
 * Placeholder card displayed while persisted settings or quiz metadata are loading.
 *
 * @param props - Active theme colors.
 * @returns Loading indicator card.
 */
function MetadataLoadingCard({ colors }: { readonly colors: ThemeColors }) {
  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderRadius: 14,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: colors.border,
        padding: 20,
        alignItems: "center",
        gap: 12,
      }}
    >
      <ActivityIndicator size="small" color={colors.primary} />
      <Text style={{ fontSize: 15, color: colors.secondaryText }}>
        Loading available grammar topics and quiz modes…
      </Text>
    </View>
  );
}

/**
 * Error card displayed when `/v1/meta` fails to load, offering retry and
 * Settings navigation actions.
 *
 * @param props - Theme colors, thrown error, and retry callback.
 * @returns Metadata error card.
 */
function MetadataErrorCard({
  colors,
  error,
  onRetry,
}: {
  readonly colors: ThemeColors;
  readonly error: unknown;
  readonly onRetry: () => void;
}) {
  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderRadius: 14,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: colors.error,
        padding: 16,
        gap: 12,
      }}
    >
      <Text selectable style={{ fontSize: 15, fontWeight: "600", color: colors.error }}>
        Unable to load quiz metadata
      </Text>
      <Text selectable style={{ fontSize: 14, color: colors.text }}>
        {error instanceof Error ? error.message : "Could not reach the quiz backend."}
      </Text>
      <Text style={{ fontSize: 13, color: colors.secondaryText }}>
        Tip: Check your API Base URL or enable Offline Demo Mode in Settings.
      </Text>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Pressable
          onPress={onRetry}
          style={({ pressed }) => ({
            flex: 1,
            paddingVertical: 12,
            borderRadius: 10,
            borderCurve: "continuous",
            backgroundColor: colors.primary,
            alignItems: "center",
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Text style={{ color: colors.primaryText, fontWeight: "600", fontSize: 15 }}>
            Retry
          </Text>
        </Pressable>

        <Link href="/settings" asChild>
          <Pressable
            style={({ pressed }) => ({
              flex: 1,
              paddingVertical: 12,
              borderRadius: 10,
              borderCurve: "continuous",
              backgroundColor: colors.secondarySurface,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: "center",
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text style={{ color: colors.text, fontWeight: "600", fontSize: 15 }}>
              Open Settings
            </Text>
          </Pressable>
        </Link>
      </View>
    </View>
  );
}

/**
 * Quiz setup screen (`/`). Loads available JLPT levels, topics, question types,
 * and answer modes, validates user selections, starts a quiz session, and
 * navigates to `/quiz`.
 *
 * @returns Setup screen element.
 */
export default function SetupScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = getThemeColors(colorScheme);
  const { settings, isLoaded } = useSettings();
  const { startQuiz } = useQuizStore();

  const [selectedLevel, setSelectedLevel] = useState<JLPTLevel | null>(null);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<QuizType[] | null>(null);
  const [selectedMode, setSelectedMode] = useState<QuizMode | null>(null);
  const [editedCountInput, setEditedCountInput] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const countInput = editedCountInput ?? String(settings.defaultCount);

  const metaQuery = useQuery({
    queryKey: ["meta", settings.offlineDemoMode, settings.apiBaseUrl],
    enabled: isLoaded,
    queryFn: () => resolveQuizClient(settings).getMeta(),
  });

  const createQuizMutation = useMutation({
    mutationFn: (request: CreateQuizRequest) =>
      resolveQuizClient(settings).createQuiz(request),
    onSuccess: (quiz) => {
      startQuiz(quiz);
      router.push("/quiz");
    },
  });

  if (!isLoaded || metaQuery.isPending) {
    return (
      <SetupScrollContainer settings={settings} colors={colors}>
        <MetadataLoadingCard colors={colors} />
      </SetupScrollContainer>
    );
  }

  if (metaQuery.isError || !metaQuery.data) {
    return (
      <SetupScrollContainer settings={settings} colors={colors}>
        <MetadataErrorCard
          colors={colors}
          error={metaQuery.error}
          onRetry={() => {
            void metaQuery.refetch();
          }}
        />
      </SetupScrollContainer>
    );
  }

  const meta = metaQuery.data;
  const activeLevel = selectedLevel ?? meta.levels[0] ?? "N5";
  const activeTypes = selectedTypes ?? [...meta.quiz_types];
  const activeMode =
    selectedMode ?? settings.defaultMode ?? meta.quiz_modes[0] ?? "multiple_choice";

  function toggleTopic(topic: string) {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic],
    );
  }

  function toggleQuizType(quizType: QuizType) {
    setValidationError(null);
    setSelectedTypes((prev) => {
      const current = prev ?? [...meta.quiz_types];
      return current.includes(quizType)
        ? current.filter((item) => item !== quizType)
        : [...current, quizType];
    });
  }

  function adjustCount(delta: number) {
    setValidationError(null);
    const parsed = Number.parseInt(countInput, 10);
    const base = Number.isNaN(parsed) ? settings.defaultCount : parsed;
    setEditedCountInput(String(clampQuizCount(base + delta)));
  }

  function handleStart() {
    if (activeTypes.length === 0) {
      setValidationError("Select at least one question type.");
      return;
    }

    const parsedCount = Number.parseInt(countInput.trim(), 10);
    if (
      !/^\d+$/.test(countInput.trim()) ||
      parsedCount < MIN_QUIZ_COUNT ||
      parsedCount > MAX_QUIZ_COUNT
    ) {
      setValidationError(
        `Question count must be a whole number between ${MIN_QUIZ_COUNT} and ${MAX_QUIZ_COUNT}.`,
      );
      return;
    }

    setValidationError(null);
    createQuizMutation.mutate({
      level: activeLevel,
      topics: selectedTopics.length > 0 ? selectedTopics : undefined,
      quiz_types: activeTypes,
      mode: activeMode,
      count: parsedCount,
    });
  }

  const levelOptions = meta.levels.map((level) => ({
    value: level,
    label: level,
  }));
  const topicOptions = meta.topics.map((topic) => ({
    value: topic,
    label: formatTopicLabel(topic),
  }));
  const quizTypeOptions = meta.quiz_types.map((quizType) => ({
    value: quizType,
    label: QUIZ_TYPE_LABELS[quizType],
  }));
  const quizModeOptions = meta.quiz_modes.map((mode) => ({
    value: mode,
    label: QUIZ_MODE_LABELS[mode],
  }));

  return (
    <SetupScrollContainer settings={settings} colors={colors}>
      <View
        style={{
          backgroundColor: colors.card,
          borderRadius: 14,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: colors.border,
          padding: 16,
          gap: 18,
        }}
      >
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 18, fontWeight: "700", color: colors.text }}>
            Configure Your Quiz
          </Text>
          <Text style={{ fontSize: 13, color: colors.secondaryText }}>
            Dataset {meta.dataset_version}
          </Text>
        </View>

        <OptionChipGroup
          title="JLPT Level"
          options={levelOptions}
          isSelected={(level) => activeLevel === level}
          onSelect={setSelectedLevel}
          role="radio"
          colors={colors}
        />

        <OptionChipGroup
          title="Topics (optional — leave unselected for all)"
          options={topicOptions}
          isSelected={(topic) => selectedTopics.includes(topic)}
          onSelect={toggleTopic}
          role="checkbox"
          colors={colors}
          compact
        />

        <OptionChipGroup
          title="Question Types"
          options={quizTypeOptions}
          isSelected={(quizType) => activeTypes.includes(quizType)}
          onSelect={toggleQuizType}
          role="checkbox"
          colors={colors}
        />

        <OptionChipGroup
          title="Answer Mode"
          options={quizModeOptions}
          isSelected={(mode) => activeMode === mode}
          onSelect={setSelectedMode}
          role="radio"
          colors={colors}
        />

        <CountStepper
          label={`Number of questions (${MIN_QUIZ_COUNT}–${MAX_QUIZ_COUNT})`}
          value={countInput}
          onChangeText={(value) => {
            setValidationError(null);
            setEditedCountInput(value);
          }}
          onStep={adjustCount}
          colors={colors}
        />

        {(validationError || createQuizMutation.error) && (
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
            <Text selectable style={{ fontSize: 14, color: colors.error, fontWeight: "500" }}>
              {validationError ??
                (createQuizMutation.error instanceof Error
                  ? createQuizMutation.error.message
                  : "Failed to start quiz.")}
            </Text>
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          disabled={createQuizMutation.isPending}
          onPress={handleStart}
          style={({ pressed }) => ({
            paddingVertical: 14,
            borderRadius: 12,
            borderCurve: "continuous",
            backgroundColor: colors.primary,
            alignItems: "center",
            opacity: createQuizMutation.isPending ? 0.6 : pressed ? 0.85 : 1,
          })}
        >
          <Text style={{ color: colors.primaryText, fontSize: 16, fontWeight: "700" }}>
            {createQuizMutation.isPending ? "Generating Quiz…" : "Start Quiz"}
          </Text>
        </Pressable>
      </View>
    </SetupScrollContainer>
  );
}
