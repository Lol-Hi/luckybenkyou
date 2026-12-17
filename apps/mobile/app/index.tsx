import {
  createQuizApiClient,
  type CreateQuizRequest,
  type JLPTLevel,
  type Quiz,
  type QuizMode,
  type QuizType,
} from "@luckybenkyou/api-client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import { createMockQuiz, getMockMeta } from "../src/lib/mockApi";
import { useQuizStore } from "../src/lib/quizStore";
import { MAX_QUIZ_COUNT, MIN_QUIZ_COUNT, clampQuizCount } from "../src/lib/settings";
import { useSettings } from "../src/lib/settingsContext";
import { getThemeColors } from "../src/theme/colors";

const TOPIC_LABELS: Record<string, string> = {
  copula: "Copula (だ / です)",
  particles: "Particles (助詞)",
  "transitive-verbs": "Transitive Verbs",
  adjectives: "Adjectives (い / な)",
  advice: "Advice (〜ほうがいい)",
};

const QUIZ_TYPE_LABELS: Record<QuizType, string> = {
  particle: "Particle",
  form: "Conjugated form",
};

const QUIZ_MODE_LABELS: Record<QuizMode, string> = {
  multiple_choice: "Multiple choice",
  typed: "Typed input",
};

function formatTopicLabel(topic: string): string {
  return (
    TOPIC_LABELS[topic] ??
    topic
      .split("-")
      .map((part) => (part[0] ? part[0].toUpperCase() + part.slice(1) : part))
      .join(" ")
  );
}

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
  const [countInput, setCountInput] = useState<string>(String(settings.defaultCount));
  const [hasEditedCount, setHasEditedCount] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isLoaded && !hasEditedCount) {
      setCountInput(String(settings.defaultCount));
    }
  }, [isLoaded, hasEditedCount, settings.defaultCount]);

  const metaQuery = useQuery({
    queryKey: ["meta", settings.offlineDemoMode, settings.apiBaseUrl],
    enabled: isLoaded,
    queryFn: async () => {
      if (settings.offlineDemoMode) {
        return getMockMeta();
      }
      const client = createQuizApiClient(settings.apiBaseUrl);
      return client.getMeta();
    },
  });

  const createQuizMutation = useMutation({
    mutationFn: async (request: CreateQuizRequest): Promise<Quiz> => {
      if (settings.offlineDemoMode) {
        return createMockQuiz(request);
      }
      const client = createQuizApiClient(settings.apiBaseUrl);
      return client.createQuiz(request);
    },
    onSuccess: (quiz) => {
      startQuiz(quiz);
      router.push("/quiz");
    },
  });

  const meta = metaQuery.data;
  const activeLevel = selectedLevel ?? meta?.levels[0] ?? "N5";
  const activeTypes = selectedTypes ?? (meta ? [...meta.quiz_types] : ["particle", "form"]);
  const activeMode = selectedMode ?? settings.defaultMode ?? meta?.quiz_modes[0] ?? "multiple_choice";

  function toggleTopic(topic: string) {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic],
    );
  }

  function toggleQuizType(quizType: QuizType) {
    setValidationError(null);
    setSelectedTypes((prev) => {
      const current = prev ?? (meta ? [...meta.quiz_types] : ["particle", "form"]);
      return current.includes(quizType)
        ? current.filter((item) => item !== quizType)
        : [...current, quizType];
    });
  }

  function adjustCount(delta: number) {
    setValidationError(null);
    setHasEditedCount(true);
    const parsed = Number.parseInt(countInput, 10);
    const base = Number.isNaN(parsed) ? settings.defaultCount : parsed;
    setCountInput(String(clampQuizCount(base + delta)));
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

      {!isLoaded || metaQuery.isPending ? (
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
      ) : metaQuery.isError || !meta ? (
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
            {metaQuery.error instanceof Error
              ? metaQuery.error.message
              : "Could not reach the quiz backend."}
          </Text>
          <Text style={{ fontSize: 13, color: colors.secondaryText }}>
            Tip: Check your API Base URL or enable Offline Demo Mode in Settings.
          </Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable
              onPress={() => {
                void metaQuery.refetch();
              }}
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
      ) : (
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

          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
              JLPT Level
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {meta.levels.map((level) => {
                const selected = activeLevel === level;
                return (
                  <Pressable
                    key={level}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => setSelectedLevel(level)}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 9,
                      borderRadius: 10,
                      borderCurve: "continuous",
                      borderWidth: 1,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected
                        ? colors.primarySubtle
                        : colors.secondarySurface,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: "600",
                        color: selected ? colors.primary : colors.text,
                      }}
                    >
                      {level}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
              Topics (optional — leave unselected for all)
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {meta.topics.map((topic) => {
                const selected = selectedTopics.includes(topic);
                return (
                  <Pressable
                    key={topic}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    onPress={() => toggleTopic(topic)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                      borderCurve: "continuous",
                      borderWidth: 1,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected
                        ? colors.primarySubtle
                        : colors.secondarySurface,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "600",
                        color: selected ? colors.primary : colors.text,
                      }}
                    >
                      {formatTopicLabel(topic)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
              Question Types
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {meta.quiz_types.map((quizType) => {
                const selected = activeTypes.includes(quizType);
                return (
                  <Pressable
                    key={quizType}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    onPress={() => toggleQuizType(quizType)}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 9,
                      borderRadius: 10,
                      borderCurve: "continuous",
                      borderWidth: 1,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected
                        ? colors.primarySubtle
                        : colors.secondarySurface,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: "600",
                        color: selected ? colors.primary : colors.text,
                      }}
                    >
                      {QUIZ_TYPE_LABELS[quizType]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
              Answer Mode
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {meta.quiz_modes.map((mode) => {
                const selected = activeMode === mode;
                return (
                  <Pressable
                    key={mode}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => setSelectedMode(mode)}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 9,
                      borderRadius: 10,
                      borderCurve: "continuous",
                      borderWidth: 1,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected
                        ? colors.primarySubtle
                        : colors.secondarySurface,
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

          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
              Number of questions ({MIN_QUIZ_COUNT}–{MAX_QUIZ_COUNT})
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Decrease question count"
                onPress={() => adjustCount(-1)}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  borderCurve: "continuous",
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.secondarySurface,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontSize: 20, fontWeight: "600", color: colors.text }}>
                  −
                </Text>
              </Pressable>

              <TextInput
                accessibilityLabel="Number of questions"
                keyboardType="number-pad"
                value={countInput}
                onChangeText={(value) => {
                  setValidationError(null);
                  setHasEditedCount(true);
                  setCountInput(value);
                }}
                style={{
                  minWidth: 72,
                  height: 44,
                  borderRadius: 10,
                  borderCurve: "continuous",
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.secondarySurface,
                  color: colors.text,
                  textAlign: "center",
                  fontSize: 16,
                  fontWeight: "600",
                  fontVariant: ["tabular-nums"],
                  paddingHorizontal: 12,
                }}
              />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Increase question count"
                onPress={() => adjustCount(1)}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  borderCurve: "continuous",
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.secondarySurface,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontSize: 20, fontWeight: "600", color: colors.text }}>
                  +
                </Text>
              </Pressable>
            </View>
          </View>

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
      )}
    </ScrollView>
  );
}
