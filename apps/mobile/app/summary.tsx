import {
  getQuizSummary,
  getResultBlankHint,
  type QuizItemResult,
} from "@luckybenkyou/quiz-core";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View, useColorScheme } from "react-native";
import { FuriganaSentence } from "../src/components/FuriganaSentence";
import { useQuizStore } from "../src/lib/quizStore";
import { useSettings } from "../src/lib/settingsContext";
import { getThemeColors, type ThemeColors } from "../src/theme/colors";

/**
 * Displays a single reviewed quiz item with its filled sentence, user answer,
 * expected answer, and optional dictionary-form grammar hint.
 *
 * @param props - Graded item result, zero-based index, furigana toggle, and theme colors.
 * @returns Item review card.
 */
function ReviewItemCard({
  result,
  index,
  showFurigana,
  colors,
}: {
  readonly result: QuizItemResult;
  readonly index: number;
  readonly showFurigana: boolean;
  readonly colors: ThemeColors;
}) {
  const blankHint = getResultBlankHint(result);

  return (
    <View
      style={{
        padding: 14,
        borderRadius: 12,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: result.isCorrect ? colors.success : colors.error,
        backgroundColor: colors.secondarySurface,
        gap: 10,
      }}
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
            fontSize: 13,
            fontWeight: "600",
            color: colors.secondaryText,
            fontVariant: ["tabular-nums"],
          }}
        >
          Question {index + 1}
        </Text>
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 3,
            borderRadius: 999,
            backgroundColor: result.isCorrect
              ? colors.successSubtle
              : colors.errorSubtle,
          }}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: "700",
              color: result.isCorrect ? colors.success : colors.error,
            }}
          >
            {result.isCorrect ? "✓ Correct" : "✕ Incorrect"}
          </Text>
        </View>
      </View>

      <FuriganaSentence
        segments={result.item.segments}
        showFurigana={showFurigana}
        fontSize={19}
        filledBlanks={{
          [result.blankId]: {
            text: result.expectedAnswer,
            state: result.isCorrect ? "correct" : "neutral",
          },
        }}
      />

      <View style={{ gap: 4 }}>
        <Text selectable style={{ fontSize: 14, color: colors.text }}>
          Your answer:{" "}
          <Text style={{ fontWeight: "600" }}>{result.userAnswer}</Text>
        </Text>
        <Text selectable style={{ fontSize: 14, color: colors.text }}>
          Correct answer:{" "}
          <Text style={{ fontWeight: "600" }}>
            {result.expectedAnswer}
            {result.expectedKana !== result.expectedAnswer
              ? ` (${result.expectedKana})`
              : ""}
          </Text>
        </Text>
        {blankHint && (
          <Text selectable style={{ fontSize: 13, color: colors.secondaryText }}>
            Target: {blankHint.dictionary_form} ({blankHint.dictionary_reading}) →{" "}
            {blankHint.target_label}
          </Text>
        )}
      </View>
    </View>
  );
}

/**
 * Quiz summary screen (`/summary`). Shows total score, accuracy percentage,
 * per-item review cards, and a button to reset state and start a new quiz.
 *
 * @returns Summary screen element, or an empty-state prompt when no session exists.
 */
export default function SummaryScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = getThemeColors(colorScheme);
  const { settings } = useSettings();
  const { session, resetQuiz } = useQuizStore();

  if (!session) {
    return (
      <View
        style={{
          flex: 1,
          padding: 20,
          justifyContent: "center",
          alignItems: "center",
          gap: 14,
        }}
      >
        <Text style={{ fontSize: 17, fontWeight: "600", color: colors.text }}>
          No quiz results yet
        </Text>
        <Text style={{ fontSize: 14, color: colors.secondaryText, textAlign: "center" }}>
          Finish a quiz to review your score and answers here.
        </Text>
        <Pressable
          onPress={() => router.replace("/")}
          style={{
            paddingHorizontal: 18,
            paddingVertical: 12,
            borderRadius: 10,
            borderCurve: "continuous",
            backgroundColor: colors.primary,
          }}
        >
          <Text style={{ color: colors.primaryText, fontWeight: "600", fontSize: 15 }}>
            Start a quiz
          </Text>
        </Pressable>
      </View>
    );
  }

  const summary = getQuizSummary(session);

  function handleNewQuiz() {
    resetQuiz();
    router.replace("/");
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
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
        <Text style={{ fontSize: 22, fontWeight: "700", color: colors.text }}>
          Quiz complete
        </Text>

        <View style={{ flexDirection: "row", gap: 12 }}>
          <View
            style={{
              flex: 1,
              padding: 14,
              borderRadius: 12,
              borderCurve: "continuous",
              backgroundColor: colors.secondarySurface,
              gap: 4,
            }}
          >
            <Text style={{ fontSize: 13, color: colors.secondaryText }}>Score</Text>
            <Text
              selectable
              style={{
                fontSize: 24,
                fontWeight: "700",
                color: colors.text,
                fontVariant: ["tabular-nums"],
              }}
            >
              {summary.correct} / {summary.total}
            </Text>
          </View>

          <View
            style={{
              flex: 1,
              padding: 14,
              borderRadius: 12,
              borderCurve: "continuous",
              backgroundColor: colors.secondarySurface,
              gap: 4,
            }}
          >
            <Text style={{ fontSize: 13, color: colors.secondaryText }}>Accuracy</Text>
            <Text
              selectable
              style={{
                fontSize: 24,
                fontWeight: "700",
                color: colors.primary,
                fontVariant: ["tabular-nums"],
              }}
            >
              {summary.accuracyPercent}%
            </Text>
          </View>
        </View>

        <Text style={{ fontSize: 17, fontWeight: "700", color: colors.text }}>
          Answer review
        </Text>

        <View style={{ gap: 12 }}>
          {summary.results.map((result, index) => (
            <ReviewItemCard
              key={`${result.formId}-${index}`}
              result={result}
              index={index}
              showFurigana={settings.showFurigana}
              colors={colors}
            />
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={handleNewQuiz}
          style={({ pressed }) => ({
            paddingVertical: 14,
            borderRadius: 12,
            borderCurve: "continuous",
            backgroundColor: colors.primary,
            alignItems: "center",
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Text style={{ color: colors.primaryText, fontSize: 16, fontWeight: "700" }}>
            New quiz
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
