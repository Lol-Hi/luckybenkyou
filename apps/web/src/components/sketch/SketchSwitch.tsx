import {
  SKETCH_COLORS,
  SKETCH_SEEDS,
  generateSketchRect,
  resolveSwitchPreset,
  type SketchSwitchState,
} from "@luckybenkyou/sketch-kit";
import { useMemo } from "react";
import { SketchSvgBox } from "./SketchSvgBox.js";

/** Props for {@link SketchSwitch}. */
interface SketchSwitchProps {
  /** Accessible label describing the switch control. */
  readonly label: string;
  /** Whether the switch is in its active (`true`) state. */
  readonly checked: boolean;
  /** Callback invoked with the toggled boolean value. */
  readonly onChange: (checked: boolean) => void;
  /** Disables interaction and applies muted styling when `true`. */
  readonly disabled?: boolean;
  /** Short label rendered when inactive; defaults to `"OFF"`. */
  readonly offText?: string;
  /** Short label rendered when active; defaults to `"ON"`. */
  readonly onText?: string;
  /** Optional deterministic roughjs seed override. */
  readonly seed?: number;
  /** Optional CSS class name. */
  readonly className?: string;
}

const TRACK_WIDTH = 68;
const TRACK_HEIGHT = 32;
const THUMB_WIDTH = 34;
const THUMB_HEIGHT = 24;

/**
 * Hand-drawn pill-shaped toggle switch (`role="switch"`) supporting `OFF`/`ON`
 * and `EN`/`日` labels plus a disabled state.
 *
 * @param props - Component props.
 */
export function SketchSwitch({
  label,
  checked,
  onChange,
  disabled = false,
  offText = "OFF",
  onText = "ON",
  seed = SKETCH_SEEDS.switchTrack,
  className,
}: SketchSwitchProps) {
  const state: SketchSwitchState = disabled
    ? "disabled"
    : checked
      ? "active"
      : "inactive";
  const preset = resolveSwitchPreset(state);

  const trackPaths = useMemo(
    () =>
      generateSketchRect({
        width: TRACK_WIDTH,
        height: TRACK_HEIGHT,
        stroke: preset.trackStroke,
        fill: preset.trackFill,
        fillStyle: "solid",
        rounded: true,
        seed,
      }),
    [preset.trackStroke, preset.trackFill, seed],
  );

  const thumbPaths = useMemo(
    () =>
      generateSketchRect({
        width: THUMB_WIDTH,
        height: THUMB_HEIGHT,
        stroke: preset.thumbStroke,
        fill: preset.thumbFill,
        fillStyle: "solid",
        rounded: true,
        seed: seed + 1,
      }),
    [preset.thumbStroke, preset.thumbFill, seed],
  );

  const textColor =
    state === "active"
      ? SKETCH_COLORS.white
      : preset.thumbTextColor;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={
        className
          ? `sketch-switch ${disabled ? "sketch-switch--disabled" : ""} ${className}`
          : `sketch-switch ${disabled ? "sketch-switch--disabled" : ""}`
      }
      style={{ width: TRACK_WIDTH, height: TRACK_HEIGHT }}
      onClick={() => {
        if (!disabled) {
          onChange(!checked);
        }
      }}
    >
      <SketchSvgBox
        width={TRACK_WIDTH}
        height={TRACK_HEIGHT}
        paths={trackPaths}
      />
      <span
        className={`sketch-switch__thumb sketch-switch__thumb--${preset.thumbPosition}`}
        style={{
          width: THUMB_WIDTH,
          height: THUMB_HEIGHT,
          color: textColor,
        }}
      >
        <SketchSvgBox
          width={THUMB_WIDTH}
          height={THUMB_HEIGHT}
          paths={thumbPaths}
        />
        <span className="sketch-switch__text">
          {checked ? onText : offText}
        </span>
      </span>
    </button>
  );
}
