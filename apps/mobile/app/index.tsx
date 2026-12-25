import {
  createQuizApiClient,
  type CreateQuizRequest,
  type JLPTLevel,
  type MetaResponse,
  type Quiz,
} from "@luckybenkyou/api-client";
import {
  MAX_QUIZ_COUNT,
  MIN_QUIZ_COUNT,
  formatQuizApiError,
} from "@luckybenkyou/quiz-core";
import {
  APP_LOGO_STACKED_ASSET,
  SKETCH_COLORS,
  SKETCH_SEEDS,
  SKETCH_STROKE,
  SKETCH_TYPOGRAPHY,
  generateSketchRect,
} from "@luckybenkyou/sketch-kit";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { RuledPaperBackground } from "../src/components/sketch/RuledPaperBackground";
import { SketchButton } from "../src/components/sketch/SketchButton";
import { SketchCheckbox } from "../src/components/sketch/SketchCheckbox";
import { SketchDropdown } from "../src/components/sketch/SketchDropdown";
import { SketchIconButton } from "../src/components/sketch/SketchIconButton";
import { SketchSlider } from "../src/components/sketch/SketchSlider";
import {
  SketchSvgBox,
  type SketchBoxSize,
} from "../src/components/sketch/SketchSvgBox";
import { SketchVector } from "../src/components/sketch/SketchVector";
import { createMockQuiz, getMockMeta } from "../src/lib/mockApi";
import { useQuizStore } from "../src/lib/quizStore";
import { clampQuizCount, type AppSettings } from "../src/lib/settings";
import { useSettings } from "../src/lib/settingsContext";

type SyllabusId = "jlpt";

interface QuizClient {
  getMeta: () => Promise<MetaResponse>;
  createQuiz: (request: CreateQuizRequest) => Promise<Quiz>;
}

function resolveQuizClient(settings: AppSettings): QuizClient {
  if (settings.offlineDemoMode) {
    return {
      getMeta: async () => getMockMeta(),
      createQuiz: async (request) => createMockQuiz(request),
    };
  }
  return createQuizApiClient(settings.apiBaseUrl);
}

function SetupShell({
  onOpenSettings,
  children,
}: {
  readonly onOpenSettings: () => void;
  readonly children: ReactNode;
}) {
  return (
    <RuledPaperBackground>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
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
            justifyContent: "flex-end",
            alignItems: "center",
          }}
        >
          <SketchIconButton
            kind="settings"
            accessibilityLabel="Open Settings"
            onPress={onOpenSettings}
          />
        </View>

        <View style={{ alignItems: "center", marginTop: -8 }}>
          <SketchVector asset={APP_LOGO_STACKED_ASSET} width={220} />
        </View>

        {children}
      </ScrollView>
    </RuledPaperBackground>
  );
}

function MetadataLoadingCard() {
  const buildCardPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: SKETCH_COLORS.purpleStroke,
        fill: SKETCH_COLORS.paperBg,
        fillStyle: "solid",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: true,
        seed: SKETCH_SEEDS.card,
      }),
    [],
  );

  return (
    <SketchSvgBox
      buildPaths={buildCardPaths}
      style={{ padding: 24, alignItems: "center", gap: 12 }}
    >
      <ActivityIndicator size="small" color={SKETCH_COLORS.purpleStroke} />
      <Text
        style={{
          fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
          fontSize: 17,
          color: SKETCH_COLORS.ink,
        }}
      >
        Loading quiz options…
      </Text>
    </SketchSvgBox>
  );
}

function MetadataErrorCard({
  error,
  onRetry,
  onOpenSettings,
}: {
  readonly error: unknown;
  readonly onRetry: () => void;
  readonly onOpenSettings: () => void;
}) {
  const buildCardPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: SKETCH_COLORS.redStroke,
        fill: SKETCH_COLORS.redSurface,
        fillStyle: "solid",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: true,
        seed: SKETCH_SEEDS.card + 1,
      }),
    [],
  );

  return (
    <SketchSvgBox
      buildPaths={buildCardPaths}
      style={{ padding: 18, gap: 12 }}
    >
      <Text
        selectable
        style={{
          fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
          fontSize: 18,
          color: SKETCH_COLORS.redStroke,
        }}
      >
        Couldn&apos;t load quiz options
      </Text>
      <Text
        selectable
        style={{
          fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
          fontSize: 15,
          color: SKETCH_COLORS.ink,
        }}
      >
        {formatQuizApiError(error, "meta")}
      </Text>
      <Text
        style={{
          fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
          fontSize: 14,
          color: SKETCH_COLORS.disabledText,
        }}
      >
        Update your server URL or switch to Offline Demo Mode in Settings.
      </Text>
      <View style={{ flexDirection: "row", gap: 12, marginTop: 4 }}>
        <SketchButton
          label="Try again"
          variant="primary"
          onPress={onRetry}
          style={{ flex: 1 }}
        />
        <SketchButton
          label="Settings"
          variant="secondary"
          onPress={onOpenSettings}
          style={{ flex: 1 }}
        />
      </View>
    </SketchSvgBox>
  );
}

/**
 * Quiz setup screen (`/`) rendered on ruled notebook paper with the stacked
 * clover logo, `Syllabus` & `Level` dropdowns, `Quiz Type` checkboxes,
 * `Quiz Length` slider, and `Start` CTA.
 *
 * @returns Setup screen element.
 */
export default function SetupScreen() {
  const router = useRouter();
  const { settings, isLoaded } = useSettings();
  const { startQuiz } = useQuizStore();

  const [syllabus, setSyllabus] = useState<SyllabusId>("jlpt");
  const [selectedLevel, setSelectedLevel] = useState<JLPTLevel | null>(null);
  const [grammarChecked, setGrammarChecked] = useState(true);
  const [editedCount, setEditedCount] = useState<number | null>(null);

  const count = clampQuizCount(editedCount ?? settings.defaultCount);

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

  const buildErrorPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: SKETCH_COLORS.redStroke,
        fill: SKETCH_COLORS.redSurface,
        fillStyle: "solid",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: true,
        seed: SKETCH_SEEDS.card + 2,
      }),
    [],
  );

  if (!isLoaded || metaQuery.isPending) {
    return (
      <SetupShell onOpenSettings={() => router.push("/settings")}>
        <MetadataLoadingCard />
      </SetupShell>
    );
  }

  if (metaQuery.isError || !metaQuery.data) {
    return (
      <SetupShell onOpenSettings={() => router.push("/settings")}>
        <MetadataErrorCard
          error={metaQuery.error}
          onRetry={() => {
            void metaQuery.refetch();
          }}
          onOpenSettings={() => router.push("/settings")}
        />
      </SetupShell>
    );
  }

  const meta = metaQuery.data;
  const activeLevel = selectedLevel ?? meta.levels[0] ?? "N5";
  const levelOptions = meta.levels.map((level) => ({
    value: level,
    label: level,
  }));

  function handleStart() {
    if (!grammarChecked) {
      return;
    }
    createQuizMutation.mutate({
      level: activeLevel,
      topics: undefined,
      quiz_types: [...meta.quiz_types],
      mode: "multiple_choice",
      count,
    });
  }

  return (
    <SetupShell onOpenSettings={() => router.push("/settings")}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <SketchDropdown
            label="Syllabus"
            value={syllabus}
            options={[{ value: "jlpt", label: "JLPT" }]}
            onSelect={setSyllabus}
            seedKey="setup-syllabus"
          />
        </View>
        <View style={{ flex: 1 }}>
          <SketchDropdown
            label="Level"
            value={activeLevel}
            options={levelOptions}
            onSelect={setSelectedLevel}
            seedKey="setup-level"
          />
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Text
          style={{
            fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
            fontSize: 16,
            color: SKETCH_COLORS.ink,
          }}
        >
          Quiz Type
        </Text>
        <SketchCheckbox
          label="Grammar"
          checked={grammarChecked}
          onChange={setGrammarChecked}
          seedKey="quiz-type-grammar"
        />
        <SketchCheckbox
          label="Vocabulary"
          checked={false}
          onChange={() => {}}
          disabled
          seedKey="quiz-type-vocabulary"
        />
        <SketchCheckbox
          label="Kanji"
          checked={false}
          onChange={() => {}}
          disabled
          seedKey="quiz-type-kanji"
        />
        {!grammarChecked && (
          <Text
            style={{
              fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
              fontSize: 14,
              color: SKETCH_COLORS.redStroke,
            }}
          >
            Select at least one quiz type to start.
          </Text>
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
          Quiz Length
        </Text>
        <SketchSlider
          min={MIN_QUIZ_COUNT}
          max={MAX_QUIZ_COUNT}
          value={count}
          onChange={setEditedCount}
          accessibilityLabel="Quiz Length"
        />
      </View>

      {createQuizMutation.error && (
        <SketchSvgBox buildPaths={buildErrorPaths} style={{ padding: 12 }}>
          <Text
            selectable
            style={{
              fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
              fontSize: 14,
              color: SKETCH_COLORS.redStroke,
            }}
          >
            {formatQuizApiError(createQuizMutation.error, "startQuiz")}
          </Text>
        </SketchSvgBox>
      )}

      <View style={{ marginTop: 4 }}>
        <SketchButton
          label={createQuizMutation.isPending ? "Starting…" : "Start"}
          variant="start"
          disabled={!grammarChecked || createQuizMutation.isPending}
          onPress={handleStart}
        />
      </View>
    </SetupShell>
  );
}
