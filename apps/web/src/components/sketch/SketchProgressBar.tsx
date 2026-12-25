import {
  SKETCH_SEEDS,
  generateSketchRect,
  resolveProgressBarPreset,
} from "@luckybenkyou/sketch-kit";
import { useMemo } from "react";
import { SketchSvgBox } from "./SketchSvgBox.js";
import { useElementSize } from "./useElementSize.js";

/** Props for {@link SketchProgressBar}. */
interface SketchProgressBarProps {
  /** Number of completed or active steps (`0` to `total`). */
  readonly current: number;
  /** Total number of steps in the quiz. */
  readonly total: number;
  /** Accessible label describing quiz progress. */
  readonly ariaLabel?: string;
  /** Optional CSS class name. */
  readonly className?: string;
}

/**
 * Hand-drawn quiz progress bar with a rounded ink border and `#a5d8ff`
 * cross-hatch completed fill.
 *
 * @param props - Component props.
 */
export function SketchProgressBar({
  current,
  total,
  ariaLabel,
  className,
}: SketchProgressBarProps) {
  const { ref, size } = useElementSize<HTMLDivElement>();
  const preset = resolveProgressBarPreset();
  const ratio = total > 0 ? Math.min(1, Math.max(0, current / total)) : 0;

  const paths = useMemo(() => {
    if (size.width <= 0 || size.height <= 0) {
      return [];
    }

    const fillWidth = Math.round((size.width - 4) * ratio);
    const fillPaths =
      fillWidth >= 8
        ? generateSketchRect({
            width: fillWidth,
            height: Math.max(8, size.height - 4),
            x: 2,
            y: 2,
            stroke: preset.fillColor,
            fill: preset.fillColor,
            fillStyle: preset.fillStyle,
            strokeWidth: 1,
            rounded: true,
            seed: SKETCH_SEEDS.progressBar + 1,
          })
        : [];

    const trackPaths = generateSketchRect({
      width: size.width,
      height: size.height,
      stroke: preset.trackStroke,
      fill: "none",
      fillStyle: "none",
      rounded: true,
      seed: SKETCH_SEEDS.progressBar,
    });

    return [...fillPaths, ...trackPaths];
  }, [size.width, size.height, ratio, preset.fillColor, preset.fillStyle, preset.trackStroke]);

  return (
    <div
      ref={ref}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={current}
      aria-label={ariaLabel}
      className={
        className ? `sketch-progress ${className}` : "sketch-progress"
      }
    >
      <SketchSvgBox width={size.width} height={size.height} paths={paths} />
    </div>
  );
}
