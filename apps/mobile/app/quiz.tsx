import type { Blank, Choice } from "@luckybenkyou/api-client";
import {
  getActiveChoices,
  getBlankHintRubySegments,
  getChoiceRubySegments,
  getCurrentQuizItem,
  getFilledBlankRubySegments,
  getLastReviewedResult,
  type QuizItemResult,
} from "@luckybenkyou/quiz-core";
import {
  SKETCH_COLORS,
  SKETCH_TYPOGRAPHY,
  generateSketchUnderline,
  hashSeed,
  resolveQuestionOptionPreset,
  type SketchQuestionOptionState,
} from "@luckybenkyou/sketch-kit";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { FuriganaSentence } from "../src/components/FuriganaSentence";
import { RubyText } from "../src/components/RubyText";
import type { FuriganaBlankFill } from "../src/lib/furigana";
import { RuledPaperBackground } from "../src/components/sketch/RuledPaperBackground";
import { SketchButton } from "../src/components/sketch/SketchButton";
import { SketchIconButton } from "../src/components/sketch/SketchIconButton";
import { SketchProgressBar } from "../src/components/sketch/SketchProgressBar";
import { SketchStamp } from "../src/components/sketch/SketchStamp";
import { useQuizStore } from "../src/lib/quizStore";
import { useSettings } from "../src/lib/settingsContext";

interface QuestionOptionProps {
  readonly choice: Choice;
  readonly state: SketchQuestionOptionState;
  readonly showFurigana: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
}

function QuestionOption({
  choice,
  state,
  showFurigana,
  disabled,
  onPress,
}: QuestionOptionProps) {
  const [contentWidth, setContentWidth] = useState(0);
  const preset = resolveQuestionOptionPreset(state);
  const underlineCount = preset.underlineCount;

  const underlinePaths =
    underlineCount !== 0 && contentWidth > 0
      ? generateSketchUnderline({
          width: contentWidth,
          y: 2,
          count: underlineCount,
          stroke: preset.underlineColor,
          strokeWidth: 2,
          gap: 5,
          seed: hashSeed(`option-${choice.surface}`),
        })
      : [];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={choice.surface}
      accessibilityState={{
        disabled,
        selected: state === "selected" || state === "correct" || state === "wrong",
      }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        alignSelf: "flex-start",
        paddingVertical: 6,
        paddingHorizontal: 4,
        opacity: pressed && !disabled ? 0.75 : 1,
      })}
    >
      <View
        onLayout={(event) => {
          const nextWidth = Math.round(event.nativeEvent.layout.width);
          setContentWidth((prev) => (prev === nextWidth ? prev : nextWidth));
        }}
        style={{
          alignItems: "center",
          paddingBottom: 6,
        }}
      >
        <RubyText
          segments={getChoiceRubySegments(choice)}
          showFurigana={showFurigana}
          fontSize={22}
          lineHeight={28}
          rubyFontSize={12}
          rubyLineHeight={15}
          rubyRowHeight={16}
          textColor={preset.textColor}
          rubyColor={preset.furiganaColor}
        />

        {underlinePaths.length > 0 && contentWidth > 0 && (
          <Svg
            pointerEvents="none"
            width={contentWidth + 6}
            height={12}
            viewBox={`-3 -1 ${contentWidth + 6} 12`}
            style={{ position: "absolute", bottom: 0, left: -3 }}
          >
            {underlinePaths.map((path, index) => (
              <Path
                key={index}
                d={path.d}
                stroke={path.stroke}
                strokeWidth={path.strokeWidth}
                fill={path.fill}
                strokeLinecap={path.strokeLinecap ?? "round"}
                strokeLinejoin={path.strokeLinejoin ?? "round"}
              />
            ))}
          </Svg>
        )}
      </View>
    </Pressable>
  );
}

function resolveOptionState(
  choice: Choice,
  blank: Blank,
  pendingChoice: string | null,
  lastResult: QuizItemResult | undefined,
): SketchQuestionOptionState {
  if (!lastResult) {
    return pendingChoice === choice.surface ? "selected" : "idle";
  }
  const isSelected = lastResult.userAnswer === choice.surface;
  const isCorrectChoice = choice.surface === blank.answer;

  if (isCorrectChoice && isSelected) {
    return "correct";
  }
  if (isSelected) {
    return "wrong";
  }
  if (isCorrectChoice) {
    return "correctHighlighted";
  }
  return "idle";
}

/**
 * Active multiple-choice quiz runner screen (`/quiz`) on ruled notebook paper.
 * Displays the top navigation/progress bar, 2-line `FuriganaSentence` with live
 * choice preview, optional grammar hint, review `SketchStamp`, borderless
 * underlined choices, and `Check` → `Next Question` / `View Summary` controls.
 *
 * @returns Quiz screen element, or an empty-session fallback when no quiz is active.
 */
export default function QuizScreen() {
  const router = useRouter();
  const { settings } = useSettings();
  const { session, submitCurrentAnswer, advanceQuestion, resetQuiz } =
    useQuizStore();
  const [pendingChoice, setPendingChoice] = useState<string | null>(null);

  useEffect(() => {
    if (session?.status === "completed") {
      router.replace("/summary");
    }
  }, [session?.status, router]);

  if (!session) {
    return (
      <RuledPaperBackground>
        <View
          style={{
            flex: 1,
            padding: 24,
            justifyContent: "center",
            alignItems: "center",
            gap: 16,
          }}
        >
          <Text
            style={{
              fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
              fontSize: 20,
              color: SKETCH_COLORS.ink,
            }}
          >
            No quiz in progress
          </Text>
          <Text
            style={{
              fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
              fontSize: 15,
              color: SKETCH_COLORS.disabledText,
              textAlign: "center",
            }}
          >
            Choose your level and question count to start practicing.
          </Text>
          <SketchButton
            label="Set up a quiz"
            variant="primary"
            onPress={() => router.replace("/")}
          />
        </View>
      </RuledPaperBackground>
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
  const isAnswering = session.status === "answering";
  const choices = getActiveChoices(session.quiz.mode, blank) ?? blank.choices ?? [];

  const pendingChoiceObj = choices.find(
    (choice) => choice.surface === pendingChoice,
  );
  const reviewedReading = lastResult
    ? lastResult.isCorrect
      ? lastResult.expectedKana
      : choices.find((choice) => choice.surface === lastResult.userAnswer)
          ?.reading
    : undefined;

  const reviewedText = lastResult
    ? lastResult.isCorrect
      ? lastResult.expectedAnswer
      : lastResult.userAnswer
    : undefined;

  const filledBlanks: Readonly<Record<string, FuriganaBlankFill>> | undefined =
    lastResult && reviewedText !== undefined
      ? {
          [blank.id]: {
            text: reviewedText,
            reading: reviewedReading,
            segments: getFilledBlankRubySegments(blank, reviewedText),
            state: lastResult.isCorrect ? "correct" : "incorrect",
          },
        }
      : pendingChoice
        ? {
            [blank.id]: {
              text: pendingChoice,
              reading: pendingChoiceObj?.reading,
              segments: getFilledBlankRubySegments(blank, pendingChoice),
              state: "neutral",
            },
          }
        : undefined;

  const progressRatio =
    total > 0
      ? (session.status === "reviewed" ? questionNumber : session.currentIndex) /
        total
      : 0;

  function handleBackToHome() {
    resetQuiz();
    router.replace("/");
  }

  function handleCheck() {
    if (!isAnswering || !pendingChoice || !blank) {
      return;
    }
    submitCurrentAnswer(pendingChoice, blank.id);
  }

  function handleNext() {
    setPendingChoice(null);
    advanceQuestion();
  }

  const questionAreaMinHeight =
    SKETCH_TYPOGRAPHY.ruledLinePitchMobile * SKETCH_TYPOGRAPHY.questionLineSpan;

  return (
    <RuledPaperBackground>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: 32,
          gap: 18,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}
        >
          <SketchIconButton
            kind="back"
            accessibilityLabel="Back to setup"
            onPress={handleBackToHome}
          />
          <SketchProgressBar progress={progressRatio} />
          <SketchIconButton
            kind="settings"
            accessibilityLabel="Open Settings"
            onPress={() => router.push("/settings")}
          />
        </View>

        <Text
          style={{
            fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
            fontSize: 17,
            color: SKETCH_COLORS.ink,
          }}
        >
          Question {questionNumber} of {total}
        </Text>

        <View
          style={{
            position: "relative",
            minHeight: questionAreaMinHeight,
            paddingRight: 64,
            gap: 10,
          }}
        >
          <FuriganaSentence
            segments={item.segments}
            filledBlanks={filledBlanks}
            showFurigana={settings.showFurigana}
            fontSize={22}
          />

          {lastResult && (
            <View
              pointerEvents="none"
              style={{ position: "absolute", right: 0, top: 0 }}
            >
              <SketchStamp
                correct={lastResult.isCorrect}
                selected={false}
                size={56}
                accessibilityLabel={
                  lastResult.isCorrect ? "Correct" : "Incorrect"
                }
              />
            </View>
          )}

          {blank.hint && (
            <View
              accessible
              accessibilityLabel={`${blank.hint.dictionary_form} to ${blank.hint.target_label}`}
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "flex-end",
                gap: 6,
                minHeight: SKETCH_TYPOGRAPHY.ruledLinePitchMobile,
              }}
            >
              <RubyText
                segments={getBlankHintRubySegments(blank.hint)}
                showFurigana={settings.showFurigana}
                fontSize={15}
                lineHeight={20}
                rubyFontSize={10}
                rubyLineHeight={12}
                rubyRowHeight={13}
                textColor={SKETCH_COLORS.ink}
                rubyColor={SKETCH_COLORS.furiganaBlue}
              />
              <Text
                style={{
                  fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                  fontSize: 15,
                  lineHeight: 20,
                  color: SKETCH_COLORS.purpleStroke,
                }}
              >
                → {blank.hint.target_label}
              </Text>
            </View>
          )}
        </View>

        <View style={{ gap: 8 }}>
          <Text
            style={{
              fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
              fontSize: 16,
              color: SKETCH_COLORS.ink,
            }}
          >
            Pick the correct option
          </Text>

          <View style={{ gap: 4 }}>
            {choices.map((choice) => (
              <QuestionOption
                key={choice.surface}
                choice={choice}
                state={resolveOptionState(
                  choice,
                  blank,
                  pendingChoice,
                  lastResult,
                )}
                showFurigana={settings.showFurigana}
                disabled={!isAnswering}
                onPress={() => setPendingChoice(choice.surface)}
              />
            ))}
          </View>
        </View>

        <View style={{ marginTop: 8 }}>
          {isAnswering ? (
            <SketchButton
              label="Check"
              variant="primary"
              disabled={pendingChoice === null}
              onPress={handleCheck}
            />
          ) : (
            <SketchButton
              label={questionNumber === total ? "View Summary" : "Next Question"}
              variant="secondary"
              onPress={handleNext}
            />
          )}
        </View>
      </ScrollView>
    </RuledPaperBackground>
  );
}
