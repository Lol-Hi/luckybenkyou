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
  formatQuizApiError,
  formatTopicLabel,
  validateQuizCount,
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
 * Top header showing the app title, Japanese subtitle, and a navigation button to `/settings`.
 *
 * @param props - Active theme colors.
 * @returns Header row element.
 */
function SetupHeader({
  colors,
}: {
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
          日本語文法クイズ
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
  colors,
  children,
}: {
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
      <SetupHeader colors={colors} />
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
        Loading quiz options…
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
        Couldn&apos;t load quiz options
      </Text>
      <Text selectable style={{ fontSize: 14, color: colors.text }}>
        {formatQuizApiError(error, "meta")}
      </Text>
      <Text style={{ fontSize: 13, color: colors.secondaryText }}>
        You can update your server URL or switch to Offline Demo Mode in Settings.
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
            Try again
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
              Open settings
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
  const [selectedTopics, setSelectedTopics] = useState<string[] | null>(null);
  const [selectedTypes, setSelectedTypes] = useState<QuizType[] | null>(null);
  const [selectedMode, setSelectedMode] = useState<QuizMode | null>(null);
  const [editedCountInput, setEditedCountInput] = useState<string | null>(null);
  const [topicsError, setTopicsError] = useState<string | null>(null);
  const [typesError, setTypesError] = useState<string | null>(null);
  const [countError, setCountError] = useState<string | null>(null);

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
      <SetupScrollContainer colors={colors}>
        <MetadataLoadingCard colors={colors} />
      </SetupScrollContainer>
    );
  }

  if (metaQuery.isError || !metaQuery.data) {
    return (
      <SetupScrollContainer colors={colors}>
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
  const activeTopics = selectedTopics ?? [...meta.topics];
  const activeTypes = selectedTypes ?? [...meta.quiz_types];
  const activeMode =
    selectedMode ?? settings.defaultMode ?? meta.quiz_modes[0] ?? "multiple_choice";
  const allTopicsSelected = activeTopics.length === meta.topics.length;

  function toggleTopic(topic: string) {
    setTopicsError(null);
    setSelectedTopics((prev) => {
      const current = prev ?? [...meta.topics];
      return current.includes(topic)
        ? current.filter((item) => item !== topic)
        : [...current, topic];
    });
  }

  function handleToggleAllTopics() {
    setTopicsError(null);
    setSelectedTopics(allTopicsSelected ? [] : [...meta.topics]);
  }

  function toggleQuizType(quizType: QuizType) {
    setTypesError(null);
    setSelectedTypes((prev) => {
      const current = prev ?? [...meta.quiz_types];
      return current.includes(quizType)
        ? current.filter((item) => item !== quizType)
        : [...current, quizType];
    });
  }

  function adjustCount(delta: number) {
    setCountError(null);
    const parsed = Number.parseInt(countInput, 10);
    const base = Number.isNaN(parsed) ? settings.defaultCount : parsed;
    setEditedCountInput(String(clampQuizCount(base + delta)));
  }

  function handleStart() {
    const nextTopicsError =
      activeTopics.length === 0 ? "Select at least one topic to start." : null;
    const nextTypesError =
      activeTypes.length === 0
        ? "Select at least one question type to start."
        : null;
    const countResult = validateQuizCount(countInput);
    const nextCountError = countResult.ok ? null : countResult.error;

    setTopicsError(nextTopicsError);
    setTypesError(nextTypesError);
    setCountError(nextCountError);

    if (nextTopicsError || nextTypesError || !countResult.ok) {
      return;
    }

    createQuizMutation.mutate({
      level: activeLevel,
      topics: allTopicsSelected ? undefined : activeTopics,
      quiz_types: activeTypes,
      mode: activeMode,
      count: countResult.count,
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
    <SetupScrollContainer colors={colors}>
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
        <Text style={{ fontSize: 18, fontWeight: "700", color: colors.text }}>
          Set up your quiz
        </Text>

        <OptionChipGroup
          title="JLPT level"
          options={levelOptions}
          isSelected={(level) => activeLevel === level}
          onSelect={setSelectedLevel}
          role="radio"
          colors={colors}
        />

        <OptionChipGroup
          title="Topics"
          options={topicOptions}
          isSelected={(topic) => activeTopics.includes(topic)}
          onSelect={toggleTopic}
          role="checkbox"
          colors={colors}
          compact
          headerAction={{
            label: allTopicsSelected ? "Clear all" : "Select all",
            onPress: handleToggleAllTopics,
          }}
          error={topicsError}
        />

        <OptionChipGroup
          title="Question types"
          options={quizTypeOptions}
          isSelected={(quizType) => activeTypes.includes(quizType)}
          onSelect={toggleQuizType}
          role="checkbox"
          colors={colors}
          error={typesError}
        />

        <OptionChipGroup
          title="Answer mode"
          options={quizModeOptions}
          isSelected={(mode) => activeMode === mode}
          onSelect={setSelectedMode}
          role="radio"
          colors={colors}
        />

        <CountStepper
          label={`Number of questions (${MIN_QUIZ_COUNT}–${MAX_QUIZ_COUNT})`}
          value={countInput}
          error={countError}
          onChangeText={(value) => {
            setCountError(null);
            setEditedCountInput(value);
          }}
          onBlur={() => {
            const result = validateQuizCount(countInput);
            setCountError(result.ok ? null : result.error);
          }}
          onStep={adjustCount}
          colors={colors}
        />

        {createQuizMutation.error && (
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
              {formatQuizApiError(createQuizMutation.error, "startQuiz")}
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
            {createQuizMutation.isPending ? "Starting quiz…" : "Start quiz"}
          </Text>
        </Pressable>
      </View>
    </SetupScrollContainer>
  );
}
