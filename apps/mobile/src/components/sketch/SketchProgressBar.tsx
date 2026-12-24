import {
  SKETCH_COLORS,
  SKETCH_SEEDS,
  SKETCH_STROKE,
  generateSketchRect,
  resolveProgressBarPreset,
} from "@luckybenkyou/sketch-kit";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { SketchSvgBox, type SketchBoxSize } from "./SketchSvgBox";

/** Props for `SketchProgressBar`. */
interface SketchProgressBarProps {
  /** Completion ratio in `[0, 1]`. */
  readonly progress: number;
  /** Bar height in dp (defaults to `14`). */
  readonly height?: number;
}

/**
 * Hand-drawn quiz progress bar with a black sketchy outline and cross-hatched
 * blue fill proportional to `progress`.
 *
 * @param props - Progress ratio (`0`–`1`) and optional bar height.
 * @returns Sketchy progress bar element.
 */
export function SketchProgressBar({
  progress,
  height = 14,
}: SketchProgressBarProps) {
  const [width, setWidth] = useState(0);
  const clamped = Math.max(0, Math.min(1, progress));
  const preset = resolveProgressBarPreset();

  const buildTrackPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: preset.trackStroke,
        fill: SKETCH_COLORS.paperBg,
        fillStyle: "solid",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: preset.rounded,
        cornerRadius: 7,
        seed: SKETCH_SEEDS.progressBar,
      }),
    [preset],
  );

  const buildFillPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: preset.trackStroke,
        fill: preset.fillColor,
        fillStyle: preset.fillStyle,
        strokeWidth: 1.5,
        rounded: preset.rounded,
        cornerRadius: 7,
        seed: SKETCH_SEEDS.progressBar + 1,
      }),
    [preset],
  );

  const fillWidth = width > 0 && clamped > 0 ? Math.max(height, width * clamped) : 0;

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ flex: 1, height }}
    >
      <SketchSvgBox
        buildPaths={buildTrackPaths}
        style={{ width: "100%", height }}
      >
        {fillWidth > 0 && (
          <SketchSvgBox
            buildPaths={buildFillPaths}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: fillWidth,
              height,
            }}
          />
        )}
      </SketchSvgBox>
    </View>
  );
}
