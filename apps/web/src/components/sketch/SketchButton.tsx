import {
  SKETCH_SEEDS,
  generateSketchRect,
  resolveButtonPreset,
  type SketchButtonVariant,
  type SketchControlState,
} from "@luckybenkyou/sketch-kit";
import { useMemo, useState, type ReactNode, type RefObject } from "react";
import { SketchSvgBox } from "./SketchSvgBox.js";
import { useElementSize } from "./useElementSize.js";

/** Props for {@link SketchButton}. */
interface SketchButtonProps {
  /** Semantic visual variant (`primary`, `secondary`, `start`, or `accent`). */
  readonly variant?: SketchButtonVariant;
  /** Button label content. */
  readonly children: ReactNode;
  /** HTML button type attribute; defaults to `"button"`. */
  readonly type?: "button" | "submit" | "reset";
  /** Disables interaction and applies muted sketchy styling when `true`. */
  readonly disabled?: boolean;
  /** Click handler invoked when the button is activated. */
  readonly onClick?: () => void;
  /** Optional `aria-busy` state for async actions. */
  readonly ariaBusy?: boolean;
  /** Optional accessible label override. */
  readonly ariaLabel?: string;
  /** Optional deterministic seed override. */
  readonly seed?: number;
  /** Optional CSS class name. */
  readonly className?: string;
  /** Optional ref forwarded to the underlying `<button>` element. */
  readonly buttonRef?: RefObject<HTMLButtonElement | null>;
}

const VARIANT_SEEDS: Readonly<Record<SketchButtonVariant, number>> = {
  primary: SKETCH_SEEDS.primaryButton,
  secondary: SKETCH_SEEDS.secondaryButton,
  start: SKETCH_SEEDS.startButton,
  accent: SKETCH_SEEDS.accentButton,
};

/**
 * Hand-drawn rectangular action button powered by `@luckybenkyou/sketch-kit`
 * presets and deterministic roughjs SVG overlays.
 *
 * @param props - Component props.
 */
export function SketchButton({
  variant = "primary",
  children,
  type = "button",
  disabled = false,
  onClick,
  ariaBusy,
  ariaLabel,
  seed,
  className,
  buttonRef,
}: SketchButtonProps) {
  const { ref, size } = useElementSize<HTMLButtonElement>();
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  const state: SketchControlState = disabled
    ? "disabled"
    : pressed
      ? "selected"
      : hovered
        ? "hover"
        : "idle";

  const preset = resolveButtonPreset(variant, state);
  const resolvedSeed = seed ?? VARIANT_SEEDS[variant];

  const paths = useMemo(
    () =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: preset.stroke,
        fill: preset.fill,
        fillStyle: preset.fillStyle,
        strokeWidth: preset.strokeWidth,
        rounded: preset.rounded,
        seed: resolvedSeed,
      }),
    [
      size.width,
      size.height,
      preset.stroke,
      preset.fill,
      preset.fillStyle,
      preset.strokeWidth,
      preset.rounded,
      resolvedSeed,
    ],
  );

  return (
    <button
      ref={(node) => {
        ref.current = node;
        if (buttonRef) {
          buttonRef.current = node;
        }
      }}
      type={type}
      disabled={disabled}
      aria-busy={ariaBusy}
      aria-label={ariaLabel}
      className={
        className
          ? `sketch-btn sketch-btn--${variant} ${className}`
          : `sketch-btn sketch-btn--${variant}`
      }
      style={{ color: preset.textColor }}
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
      <SketchSvgBox width={size.width} height={size.height} paths={paths} />
      <span className="sketch-btn__label">{children}</span>
    </button>
  );
}
