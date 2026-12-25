import {
  SKETCH_SEEDS,
  generateSketchRect,
  generateSketchX,
  resolveCheckboxPreset,
  type SketchControlState,
} from "@luckybenkyou/sketch-kit";
import { useMemo, useState } from "react";
import { SketchSvgBox } from "./SketchSvgBox.js";

/** Props for {@link SketchCheckbox}. */
interface SketchCheckboxProps {
  /** Visible checkbox label text. */
  readonly label: string;
  /** Whether the checkbox is currently checked. */
  readonly checked: boolean;
  /** Disables interaction and applies muted disabled styling when `true`. */
  readonly disabled?: boolean;
  /** Callback invoked with the next checked boolean when toggled. */
  readonly onChange: (checked: boolean) => void;
  /** Optional deterministic roughjs seed override. */
  readonly seed?: number;
  /** Optional CSS class name. */
  readonly className?: string;
}

const BOX_SIZE = 26;

/**
 * Hand-drawn rounded purple checkbox with `#ff8787` cross-hatch hover fill
 * and a `roughness: 1` red X mark when checked.
 *
 * @param props - Component props.
 */
export function SketchCheckbox({
  label,
  checked,
  disabled = false,
  onChange,
  seed = SKETCH_SEEDS.checkbox,
  className,
}: SketchCheckboxProps) {
  const [hovered, setHovered] = useState(false);

  const state: SketchControlState = disabled
    ? "disabled"
    : checked
      ? "selected"
      : hovered
        ? "hover"
        : "idle";

  const preset = resolveCheckboxPreset(state);

  const paths = useMemo(() => {
    const box = generateSketchRect({
      width: BOX_SIZE,
      height: BOX_SIZE,
      stroke: preset.boxStroke,
      fill: preset.boxFill,
      fillStyle: preset.boxFillStyle,
      rounded: true,
      seed,
    });

    if (!preset.showCross) {
      return box;
    }

    const cross = generateSketchX({
      width: BOX_SIZE - 8,
      height: BOX_SIZE - 8,
      x: 4,
      y: 4,
      stroke: preset.crossStroke,
      strokeWidth: 2.75,
      roughness: preset.crossRoughness,
      seed: seed + 1,
    });

    return [...box, ...cross];
  }, [preset, seed]);

  return (
    <label
      className={
        className
          ? `sketch-checkbox ${disabled ? "sketch-checkbox--disabled" : ""} ${className}`
          : `sketch-checkbox ${disabled ? "sketch-checkbox--disabled" : ""}`
      }
      onMouseEnter={() => {
        if (!disabled) {
          setHovered(true);
        }
      }}
      onMouseLeave={() => setHovered(false)}
    >
      <input
        type="checkbox"
        className="sketch-checkbox__input"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <span className="sketch-checkbox__box" aria-hidden="true">
        <SketchSvgBox width={BOX_SIZE} height={BOX_SIZE} paths={paths} />
      </span>
      <span
        className="sketch-checkbox__label"
        style={{ color: preset.labelColor }}
      >
        {label}
      </span>
    </label>
  );
}
