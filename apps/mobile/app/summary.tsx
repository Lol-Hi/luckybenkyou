import {
  getQuizSummary,
  getResultBlankHint,
  type QuizItemResult,
} from "@luckybenkyou/quiz-core";
import {
  SKETCH_COLORS,
  SKETCH_SEEDS,
  SKETCH_STROKE,
  SKETCH_TYPOGRAPHY,
  generateSketchRect,
} from "@luckybenkyou/sketch-kit";
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { FuriganaSentence } from "../src/components/FuriganaSentence";
import { RuledPaperBackground } from "../src/components/sketch/RuledPaperBackground";
import { SketchButton } from "../src/components/sketch/SketchButton";
import { SketchStamp } from "../src/components/sketch/SketchStamp";
import {
  SketchSvgBox,
  type SketchBoxSize,
} from "../src/components/sketch/SketchSvgBox";
import { useQuizStore } from "../src/lib/quizStore";
import { useSettings } from "../src/lib/settingsContext";

function PinnedReviewCard({
  result,
  index,
  showFurigana,
}: {
  readonly result: QuizItemResult;
  readonly index: number;
  readonly showFurigana: boolean;
}) {
  const blankHint = getResultBlankHint(result);
  const userAnswerReading = result.item.blanks
    .find((b) => b.id === result.blankId)
    ?.choices?.find((c) => c.surface === result.userAnswer)?.reading;
  const stroke = result.isCorrect
    ? SKETCH_COLORS.greenStroke
    : SKETCH_COLORS.redStroke;
  const fill = result.isCorrect
    ? SKETCH_COLORS.greenSurface
    : SKETCH_COLORS.redSurface;

  const buildCardPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke,
        fill,
        fillStyle: "solid",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: true,
        seed: SKETCH_SEEDS.card + index,
      }),
    [stroke, fill, index],
  );

  return (
    <SketchSvgBox
      buildPaths={buildCardPaths}
      style={{ padding: 16, gap: 10 }}
    >
      <Text
        style={{
          fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
          fontSize: 16,
          color: stroke,
        }}
      >
        Question {index + 1} — {result.isCorrect ? "正解!" : "ミス"}
      </Text>

      <FuriganaSentence
        segments={result.item.segments}
        showFurigana={showFurigana}
        fontSize={20}
        filledBlanks={{
          [result.blankId]: {
            text: result.isCorrect ? result.expectedAnswer : result.userAnswer,
            reading: result.isCorrect
              ? result.expectedKana
              : userAnswerReading,
            state: result.isCorrect ? "correct" : "incorrect",
          },
        }}
      />

      {!result.isCorrect && (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "flex-end",
            gap: 6,
          }}
        >
          <Text
            style={{
              fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
              fontSize: 16,
              color: SKETCH_COLORS.greenStroke,
            }}
          >
            Correct answer:
          </Text>
          <View style={{ alignItems: "center" }}>
            {showFurigana &&
              result.expectedKana !== result.expectedAnswer && (
                <Text
                  style={{
                    fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                    fontSize: 10,
                    lineHeight: 12,
                    color: SKETCH_COLORS.greenFillLight,
                  }}
                >
                  {result.expectedKana}
                </Text>
              )}
            <Text
              selectable
              style={{
                fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                fontSize: 16,
                color: SKETCH_COLORS.greenStroke,
              }}
            >
              {result.expectedAnswer}
            </Text>
          </View>
        </View>
      )}

      {blankHint && (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "flex-end",
            gap: 6,
          }}
        >
          <View style={{ alignItems: "center" }}>
            {showFurigana &&
              blankHint.dictionary_reading !== blankHint.dictionary_form && (
                <Text
                  style={{
                    fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                    fontSize: 10,
                    lineHeight: 12,
                    color: SKETCH_COLORS.furiganaBlue,
                  }}
                >
                  {blankHint.dictionary_reading}
                </Text>
              )}
            <Text
              selectable
              style={{
                fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                fontSize: 14,
                color: SKETCH_COLORS.ink,
              }}
            >
              {blankHint.dictionary_form}
            </Text>
          </View>
          <Text
            selectable
            style={{
              fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
              fontSize: 14,
              color: SKETCH_COLORS.ink,
            }}
          >
            → {blankHint.target_label}
          </Text>
        </View>
      )}
    </SketchSvgBox>
  );
}

/**
 * Quiz summary screen (`/summary`) on ruled notebook paper. Displays `Your Score:`,
 * a 5-per-row interactive `SketchStamp` grid, an inline review card pinned on stamp
 * tap, and the purple `New Quiz!` CTA.
 *
 * @returns Summary screen element, or an empty-state prompt when no session exists.
 */
export default function SummaryScreen() {
  const router = useRouter();
  const { settings } = useSettings();
  const { session, resetQuiz } = useQuizStore();
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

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
            No quiz results yet
          </Text>
          <Text
            style={{
              fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
              fontSize: 15,
              color: SKETCH_COLORS.disabledText,
              textAlign: "center",
            }}
          >
            Finish a quiz to review your score and stamps here.
          </Text>
          <SketchButton
            label="New Quiz!"
            variant="accent"
            onPress={() => router.replace("/")}
          />
        </View>
      </RuledPaperBackground>
    );
  }

  const summary = getQuizSummary(session);
  const selectedResult =
    selectedIndex !== null ? summary.results[selectedIndex] : undefined;

  function handleNewQuiz() {
    resetQuiz();
    router.replace("/");
  }

  return (
    <RuledPaperBackground>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 20,
          paddingBottom: 32,
          gap: 18,
        }}
      >
        <View style={{ alignItems: "center", gap: 4 }}>
          <Text
            style={{
              fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
              fontSize: 22,
              color: SKETCH_COLORS.ink,
            }}
          >
            Your Score:
          </Text>
          <Text
            selectable
            style={{
              fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
              fontSize: 44,
              color: SKETCH_COLORS.ink,
            }}
          >
            {summary.correct} / {summary.total}
          </Text>
        </View>

        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            rowGap: 12,
          }}
        >
          {summary.results.map((result, index) => (
            <View
              key={`${result.blankId}-${index}`}
              style={{
                width: "20%",
                alignItems: "center",
              }}
            >
              <SketchStamp
                correct={result.isCorrect}
                selected={selectedIndex === index}
                size={52}
                accessibilityLabel={`Question ${index + 1}: ${
                  result.isCorrect ? "Correct" : "Missed"
                }`}
                onPress={() => setSelectedIndex(index)}
              />
            </View>
          ))}
        </View>

        {!selectedResult ? (
          <Text
            style={{
              fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
              fontSize: 16,
              color: SKETCH_COLORS.ink,
              textAlign: "center",
            }}
          >
            Tap the stamp to review the question!
          </Text>
        ) : (
          selectedIndex !== null && (
            <PinnedReviewCard
              result={selectedResult}
              index={selectedIndex}
              showFurigana={settings.showFurigana}
            />
          )
        )}

        <View style={{ marginTop: 4 }}>
          <SketchButton
            label="New Quiz!"
            variant="accent"
            onPress={handleNewQuiz}
          />
        </View>
      </ScrollView>
    </RuledPaperBackground>
  );
}
