import type { Blank, Choice } from "@luckybenkyou/api-client";
import {
  buildReviewedBlankFill,
  getActiveChoices,
  getCurrentQuizItem,
  getLastReviewedResult,
  type QuizItemResult,
} from "@luckybenkyou/quiz-core";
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
import { FuriganaSentence } from "../src/components/FuriganaSentence";
import { useQuizStore } from "../src/lib/quizStore";
import { useSettings } from "../src/lib/settingsContext";
import { getThemeColors, type ThemeColors } from "../src/theme/colors";

interface ChoiceColors {
  readonly borderColor: string;
  readonly backgroundColor: string;
  readonly textColor: string;
}

/**
 * Resolves border, background, and text colors for a multiple-choice option
 * based on whether the question is reviewed, selected, and correct.
 *
 * @param isReviewed - Whether the current question has been submitted for review.
 * @param isSelected - Whether this option matches the user's submitted answer.
 * @param isCorrectChoice - Whether this option is the expected answer.
 * @param colors - Active theme color palette.
 * @returns Color triple for the choice button.
 */
function getChoiceColors(
  isReviewed: boolean,
  isSelected: boolean,
  isCorrectChoice: boolean,
  colors: ThemeColors,
): ChoiceColors {
  if (!isReviewed) {
    return {
      borderColor: colors.border,
      backgroundColor: colors.secondarySurface,
      textColor: colors.text,
    };
  }
  if (isCorrectChoice) {
    return {
      borderColor: colors.success,
      backgroundColor: colors.successSubtle,
      textColor: colors.success,
    };
  }
  if (isSelected) {
    return {
      borderColor: colors.error,
      backgroundColor: colors.errorSubtle,
      textColor: colors.error,
    };
  }
  return {
    borderColor: colors.border,
    backgroundColor: colors.secondarySurface,
    textColor: colors.text,
  };
}

/**
 * Renders multiple-choice answer buttons with optional furigana readings and
 * post-submission correctness highlighting.
 *
 * @param props - Choice options, target blank, review state, and selection callback.
 * @returns Vertical list of choice buttons.
 */
function ChoiceList({
  choices,
  blank,
  lastResult,
  isAnswering,
  showFurigana,
  colors,
  onSelectChoice,
}: {
  readonly choices: readonly Choice[];
  readonly blank: Blank;
  readonly lastResult: QuizItemResult | undefined;
  readonly isAnswering: boolean;
  readonly showFurigana: boolean;
  readonly colors: ThemeColors;
  readonly onSelectChoice: (surface: string) => void;
}) {
  const isReviewed = lastResult !== undefined;

  return (
    <View style={{ gap: 10 }}>
      {choices.map((choice) => {
        const isSelected = lastResult?.userAnswer === choice.surface;
        const isCorrectChoice = choice.surface === blank.answer;
        const choiceColors = getChoiceColors(
          isReviewed,
          isSelected,
          isCorrectChoice,
          colors,
        );

        return (
          <Pressable
            key={choice.surface}
            accessibilityRole="button"
            accessibilityState={{
              disabled: !isAnswering,
              selected: isSelected,
            }}
            disabled={!isAnswering}
            onPress={() => onSelectChoice(choice.surface)}
            style={({ pressed }) => ({
              paddingHorizontal: 14,
              paddingVertical: 14,
              borderRadius: 12,
              borderCurve: "continuous",
              borderWidth: 1.5,
              borderColor: choiceColors.borderColor,
              backgroundColor: choiceColors.backgroundColor,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              opacity: pressed && isAnswering ? 0.75 : 1,
            })}
          >
            <Text
              style={{
                fontSize: 18,
                fontWeight: "600",
                color: choiceColors.textColor,
              }}
            >
              {choice.surface}
            </Text>
            {showFurigana && choice.reading !== choice.surface && (
              <Text style={{ fontSize: 14, color: colors.secondaryText }}>
                ({choice.reading})
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Renders the free-text answer input, validation error banner, and submit
 * button for typed-mode questions.
 *
 * @param props - Controlled input value, validation error, answering state, and callbacks.
 * @returns Typed-answer input section.
 */
function TypedAnswerSection({
  typedInput,
  inputError,
  isAnswering,
  colors,
  onChangeText,
  onSubmit,
}: {
  readonly typedInput: string;
  readonly inputError: string | null;
  readonly isAnswering: boolean;
  readonly colors: ThemeColors;
  readonly onChangeText: (value: string) => void;
  readonly onSubmit: () => void;
}) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
        Your answer
      </Text>
      <Text style={{ fontSize: 13, color: colors.secondaryText }}>
        Enter kanji or hiragana.
      </Text>
      <TextInput
        accessibilityLabel="Your answer"
        autoCapitalize="none"
        autoCorrect={false}
        editable={isAnswering}
        returnKeyType="done"
        onSubmitEditing={onSubmit}
        placeholder="Type your answer..."
        placeholderTextColor={colors.secondaryText}
        value={typedInput}
        onChangeText={onChangeText}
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

      {isAnswering && (
        <Pressable
          accessibilityRole="button"
          onPress={onSubmit}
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
            Check answer
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * Displays correctness feedback, expected answer details, and the next-question
 * or summary navigation button after an answer is submitted.
 *
 * @param props - Graded item result, last-question flag, theme colors, and advance callback.
 * @returns Feedback card and advance button.
 */
function AnswerFeedbackCard({
  result,
  isLastQuestion,
  colors,
  onNext,
}: {
  readonly result: QuizItemResult;
  readonly isLastQuestion: boolean;
  readonly colors: ThemeColors;
  readonly onNext: () => void;
}) {
  return (
    <View style={{ gap: 12 }}>
      <View
        style={{
          padding: 14,
          borderRadius: 12,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: result.isCorrect ? colors.success : colors.error,
          backgroundColor: result.isCorrect ? colors.successSubtle : colors.errorSubtle,
          gap: 4,
        }}
      >
        <Text
          selectable
          style={{
            fontSize: 15,
            fontWeight: "700",
            color: result.isCorrect ? colors.success : colors.error,
          }}
        >
          {result.isCorrect ? "✓ Correct!" : "✕ Incorrect"}
        </Text>
        <Text selectable style={{ fontSize: 15, color: colors.text }}>
          {result.isCorrect
            ? `Answer: ${result.expectedAnswer}`
            : `You answered "${result.userAnswer}". Correct answer: ${result.expectedAnswer}`}
          {result.expectedKana !== result.expectedAnswer
            ? ` (${result.expectedKana})`
            : ""}
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={onNext}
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
          {isLastQuestion ? "View summary" : "Next question"}
        </Text>
      </Pressable>
    </View>
  );
}

/**
 * Active quiz screen (`/quiz`). Presents one question at a time in either
 * multiple-choice or typed mode, displays immediate answer feedback, and
 * redirects to `/summary` upon completion.
 *
 * @returns Quiz screen element, or an empty-session fallback when no quiz is active.
 */
export default function QuizScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = getThemeColors(colorScheme);
  const { settings } = useSettings();
  const { session, submitCurrentAnswer, advanceQuestion } = useQuizStore();

  const [typedInput, setTypedInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);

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
          No quiz in progress
        </Text>
        <Text style={{ fontSize: 14, color: colors.secondaryText, textAlign: "center" }}>
          Choose your topics and question count to start practicing.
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
            Set up a quiz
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
  const lastResult = getLastReviewedResult(session);
  const filledBlanks = lastResult
    ? buildReviewedBlankFill(blank, lastResult)
    : undefined;
  const activeChoices = getActiveChoices(session.quiz.mode, blank);
  const isAnswering = session.status === "answering";

  const progressRatio =
    total > 0
      ? (session.status === "reviewed" ? questionNumber : session.currentIndex) / total
      : 0;

  function handleTypedSubmit() {
    if (!isAnswering || !blank) {
      return;
    }

    if (typedInput.trim().length === 0) {
      setInputError("Enter an answer before checking.");
      return;
    }

    setInputError(null);
    submitCurrentAnswer(typedInput, blank.id);
  }

  function handleNext() {
    setTypedInput("");
    setInputError(null);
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

        {activeChoices ? (
          <ChoiceList
            choices={activeChoices}
            blank={blank}
            lastResult={lastResult}
            isAnswering={isAnswering}
            showFurigana={settings.showFurigana}
            colors={colors}
            onSelectChoice={(surface) => submitCurrentAnswer(surface, blank.id)}
          />
        ) : (
          <TypedAnswerSection
            typedInput={typedInput}
            inputError={inputError}
            isAnswering={isAnswering}
            colors={colors}
            onChangeText={(value) => {
              setInputError(null);
              setTypedInput(value);
            }}
            onSubmit={handleTypedSubmit}
          />
        )}

        {lastResult && (
          <AnswerFeedbackCard
            result={lastResult}
            isLastQuestion={questionNumber === total}
            colors={colors}
            onNext={handleNext}
          />
        )}
      </View>
    </ScrollView>
  );
}
