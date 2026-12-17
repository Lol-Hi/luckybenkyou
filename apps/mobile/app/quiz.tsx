import { getCurrentQuizItem } from "@luckybenkyou/quiz-core";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import {
  FuriganaSentence,
  type BlankFill,
} from "../src/components/FuriganaSentence";
import { useQuizStore } from "../src/lib/quizStore";
import { useSettings } from "../src/lib/settingsContext";
import { getThemeColors } from "../src/theme/colors";

export default function QuizScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = getThemeColors(colorScheme);
  const { settings } = useSettings();
  const { session, submitCurrentAnswer, advanceQuestion } = useQuizStore();

  const [typedInput, setTypedInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);

  useEffect(() => {
    setTypedInput("");
    setInputError(null);
  }, [session?.currentIndex]);

  useEffect(() => {
    if (session?.status === "completed") {
      router.replace("/summary");
    }
  }, [session?.status, router]);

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
          No active quiz session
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
            Go to Setup
          </Text>
        </Pressable>
      </View>
    );
  }

  const item = getCurrentQuizItem(session);
  const blank = item?.blanks[0];

  if (!item || !blank) {
    return null;
  }

  const total = session.quiz.items.length;
  const questionNumber = session.currentIndex + 1;
  const lastResult =
    session.status === "reviewed"
      ? session.results[session.results.length - 1]
      : undefined;

  const filledBlanks: Record<string, BlankFill> | undefined = lastResult
    ? {
        [blank.id]: {
          text: blank.answer,
          state: lastResult.isCorrect ? "correct" : "incorrect",
        },
      }
    : undefined;

  const isMultipleChoice =
    session.quiz.mode === "multiple_choice" &&
    Array.isArray(blank.choices) &&
    blank.choices.length > 0;

  const progressRatio =
    total > 0
      ? (session.status === "reviewed" ? questionNumber : session.currentIndex) / total
      : 0;

  function handleTypedSubmit() {
    if (!session || session.status !== "answering" || !blank) {
      return;
    }

    if (typedInput.trim().length === 0) {
      setInputError("Please enter an answer before checking.");
      return;
    }

    setInputError(null);
    submitCurrentAnswer(typedInput, blank.id);
  }

  function handleNext() {
    if (questionNumber >= total) {
      advanceQuestion();
      router.replace("/summary");
      return;
    }
    advanceQuestion();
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
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Text
            style={{
              fontSize: 14,
              fontWeight: "600",
              color: colors.secondaryText,
              fontVariant: ["tabular-nums"],
            }}
          >
            Question {questionNumber} of {total}
          </Text>

          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: colors.primarySubtle,
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>
              {blank.type === "particle" ? "Particle" : "Form"}
            </Text>
          </View>
        </View>

        <View
          style={{
            height: 6,
            borderRadius: 999,
            backgroundColor: colors.secondarySurface,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              width: `${Math.round(progressRatio * 100)}%`,
              height: "100%",
              backgroundColor: colors.primary,
            }}
          />
        </View>

        <Text style={{ fontSize: 18, fontWeight: "700", color: colors.text }}>
          Complete the sentence
        </Text>

        <View
          style={{
            padding: 14,
            borderRadius: 12,
            borderCurve: "continuous",
            backgroundColor: colors.secondarySurface,
            gap: 12,
          }}
        >
          <FuriganaSentence
            segments={item.segments}
            filledBlanks={filledBlanks}
            showFurigana={settings.showFurigana}
            fontSize={22}
          />

          {blank.hint && (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 6,
                paddingTop: 8,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: "600", color: colors.secondaryText }}>
                Hint:
              </Text>
              <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
                {blank.hint.dictionary_form}
                {settings.showFurigana &&
                blank.hint.dictionary_reading !== blank.hint.dictionary_form
                  ? ` (${blank.hint.dictionary_reading})`
                  : ""}
              </Text>
              <Text style={{ fontSize: 14, color: colors.secondaryText }}>→</Text>
              <Text style={{ fontSize: 14, fontWeight: "600", color: colors.primary }}>
                {blank.hint.target_label}
              </Text>
            </View>
          )}
        </View>

        {isMultipleChoice ? (
          <View style={{ gap: 10 }}>
            {blank.choices!.map((choice) => {
              const isSelected = lastResult?.userAnswer === choice.surface;
              const isCorrectChoice = choice.surface === blank.answer;

              let borderColor = colors.border;
              let backgroundColor = colors.secondarySurface;
              let textColor = colors.text;

              if (session.status === "reviewed") {
                if (isCorrectChoice) {
                  borderColor = colors.success;
                  backgroundColor = colors.successSubtle;
                  textColor = colors.success;
                } else if (isSelected) {
                  borderColor = colors.error;
                  backgroundColor = colors.errorSubtle;
                  textColor = colors.error;
                }
              }

              return (
                <Pressable
                  key={choice.surface}
                  accessibilityRole="button"
                  accessibilityState={{
                    disabled: session.status !== "answering",
                    selected: isSelected,
                  }}
                  disabled={session.status !== "answering"}
                  onPress={() => submitCurrentAnswer(choice.surface, blank.id)}
                  style={({ pressed }) => ({
                    paddingHorizontal: 14,
                    paddingVertical: 14,
                    borderRadius: 12,
                    borderCurve: "continuous",
                    borderWidth: 1.5,
                    borderColor,
                    backgroundColor,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    opacity: pressed && session.status === "answering" ? 0.75 : 1,
                  })}
                >
                  <Text style={{ fontSize: 18, fontWeight: "600", color: textColor }}>
                    {choice.surface}
                  </Text>
                  {settings.showFurigana && choice.reading !== choice.surface && (
                    <Text style={{ fontSize: 14, color: colors.secondaryText }}>
                      ({choice.reading})
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
              Your answer
            </Text>
            <Text style={{ fontSize: 13, color: colors.secondaryText }}>
              Enter kanji or hiragana (full-width and extra spaces are normalized).
            </Text>
            <TextInput
              accessibilityLabel="Your answer"
              autoCapitalize="none"
              autoCorrect={false}
              editable={session.status === "answering"}
              returnKeyType="done"
              onSubmitEditing={handleTypedSubmit}
              placeholder="Type your answer..."
              placeholderTextColor={colors.secondaryText}
              value={typedInput}
              onChangeText={(value) => {
                setInputError(null);
                setTypedInput(value);
              }}
              style={{
                minHeight: 48,
                borderRadius: 10,
                borderCurve: "continuous",
                borderWidth: 1,
                borderColor: inputError ? colors.error : colors.border,
                backgroundColor: colors.secondarySurface,
                color: colors.text,
                fontSize: 18,
                paddingHorizontal: 14,
                paddingVertical: 10,
              }}
            />

            {inputError && (
              <Text selectable style={{ fontSize: 13, color: colors.error, fontWeight: "500" }}>
                {inputError}
              </Text>
            )}

            {session.status === "answering" && (
              <Pressable
                accessibilityRole="button"
                onPress={handleTypedSubmit}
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
                  Check Answer
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {lastResult && (
          <View style={{ gap: 12 }}>
            <View
              style={{
                padding: 14,
                borderRadius: 12,
                borderCurve: "continuous",
                borderWidth: 1,
                borderColor: lastResult.isCorrect ? colors.success : colors.error,
                backgroundColor: lastResult.isCorrect
                  ? colors.successSubtle
                  : colors.errorSubtle,
                gap: 4,
              }}
            >
              <Text
                selectable
                style={{
                  fontSize: 15,
                  fontWeight: "700",
                  color: lastResult.isCorrect ? colors.success : colors.error,
                }}
              >
                {lastResult.isCorrect ? "✓ Correct!" : "✕ Incorrect"}
              </Text>
              <Text selectable style={{ fontSize: 15, color: colors.text }}>
                {lastResult.isCorrect
                  ? `Answer: ${lastResult.expectedAnswer}`
                  : `You answered "${lastResult.userAnswer}". Correct answer: ${lastResult.expectedAnswer}`}
                {lastResult.expectedKana !== lastResult.expectedAnswer
                  ? ` (${lastResult.expectedKana})`
                  : ""}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={handleNext}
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
                {questionNumber === total ? "View Summary" : "Next Question"}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </ScrollView>
  );
}
