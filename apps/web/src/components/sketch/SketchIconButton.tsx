import {
  SKETCH_SEEDS,
  generateSketchLeftArrow,
  generateSketchRect,
  generateSketchX,
  resolveIconButtonPreset,
  type SketchControlState,
  type SketchIconButtonKind,
} from "@luckybenkyou/sketch-kit";
import { useMemo, useState } from "react";
import { SketchSvgBox } from "./SketchSvgBox.js";

/** Props for {@link SketchIconButton}. */
interface SketchIconButtonProps {
  /** Icon button role (`close`, `back`, or `settings`). */
  readonly kind: SketchIconButtonKind;
  /** Accessible label describing the button action. */
  readonly ariaLabel: string;
  /** Disables interaction when `true`. */
  readonly disabled?: boolean;
  /** Click handler invoked when activated. */
  readonly onClick?: () => void;
  /** Square button dimension in CSS pixels; defaults to `40`. */
  readonly size?: number;
  /** Optional CSS class name. */
  readonly className?: string;
}

const KIND_SEEDS: Readonly<Record<SketchIconButtonKind, number>> = {
  close: SKETCH_SEEDS.closeButton,
  back: SKETCH_SEEDS.backButton,
  settings: SKETCH_SEEDS.settingsButton,
};

/**
 * Square sharp-cornered sketchy icon button (`close`, `back`, or `settings`).
 *
 * @param props - Component props.
 */
export function SketchIconButton({
  kind,
  ariaLabel,
  disabled = false,
  onClick,
  size = 40,
  className,
}: SketchIconButtonProps) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  const state: SketchControlState = disabled
    ? "disabled"
    : pressed
      ? "selected"
      : hovered
        ? "hover"
        : "idle";

  const preset = resolveIconButtonPreset(kind, state);
  const seed = KIND_SEEDS[kind];

  const paths = useMemo(() => {
    const box = generateSketchRect({
      width: size,
      height: size,
      stroke: preset.stroke,
      fill: preset.fill,
      fillStyle: preset.fillStyle,
      strokeWidth: preset.strokeWidth,
      rounded: false,
      seed,
    });

    const inset = 10;
    const glyphSize = size - inset * 2;
    if (kind === "back") {
      return [
        ...box,
        ...generateSketchLeftArrow({
          width: glyphSize,
          height: glyphSize,
          x: inset,
          y: inset,
          stroke: preset.iconColor,
          strokeWidth: 2.25,
          seed: seed + 1,
        }),
      ];
    }
    if (kind === "close") {
      return [
        ...box,
        ...generateSketchX({
          width: glyphSize,
          height: glyphSize,
          x: inset,
          y: inset,
          stroke: preset.iconColor,
          strokeWidth: 2.25,
          seed: seed + 1,
        }),
      ];
    }
    return box;
  }, [kind, size, preset, seed]);

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel}
      className={
        className ? `sketch-icon-btn ${className}` : "sketch-icon-btn"
      }
      style={{ width: size, height: size, color: preset.iconColor }}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setPressed(false);
      }}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onBlur={() => setPressed(false)}
    >
      <SketchSvgBox width={size} height={size} paths={paths} />
      {kind === "settings" && (
        <svg
          aria-hidden="true"
          width={18}
          height={18}
          viewBox="0 0 24 24"
          fill="none"
          stroke={preset.iconColor}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12" />
        </svg>
      )}
    </button>
  );
}
