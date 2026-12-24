import {
  CORRECT_STAMP_IDLE_ASSET,
  CORRECT_STAMP_SELECTED_ASSET,
  WRONG_STAMP_IDLE_ASSET,
  WRONG_STAMP_SELECTED_ASSET,
} from "@luckybenkyou/sketch-kit";
import { SketchVector } from "./SketchVector.js";

/** Props for {@link SketchStamp}. */
interface SketchStampProps {
  /** Whether the stamp represents a correct (`正解!`) or wrong (`ミス`) outcome. */
  readonly correct: boolean;
  /** Whether the stamp is currently selected/pinned (uses solid fill). */
  readonly selected?: boolean;
  /** Rendered stamp width and height in pixels. */
  readonly size?: number;
  /** Accessible label for screen readers. */
  readonly ariaLabel?: string;
  /** Optional click handler; renders an interactive `<button>` when provided. */
  readonly onClick?: () => void;
  /** Optional hover enter handler for summary previewing. */
  readonly onMouseEnter?: () => void;
  /** Optional hover leave handler for summary previewing. */
  readonly onMouseLeave?: () => void;
  /** Optional `aria-pressed` state when used as a toggleable stamp button. */
  readonly ariaPressed?: boolean;
  /** Optional CSS class name. */
  readonly className?: string;
}

/**
 * Renders the hand-drawn `正解!` or `ミス` stamp sprite in either idle or
 * selected state, optionally wrapped in an interactive button for summary review.
 *
 * @param props - Component props.
 */
export function SketchStamp({
  correct,
  selected = false,
  size = 76,
  ariaLabel,
  onClick,
  onMouseEnter,
  onMouseLeave,
  ariaPressed,
  className,
}: SketchStampProps) {
  const asset = correct
    ? selected
      ? CORRECT_STAMP_SELECTED_ASSET
      : CORRECT_STAMP_IDLE_ASSET
    : selected
      ? WRONG_STAMP_SELECTED_ASSET
      : WRONG_STAMP_IDLE_ASSET;

  const vector = (
    <SketchVector
      asset={asset}
      width={size}
      height={size}
      ariaLabel={onClick ? undefined : ariaLabel}
      ariaHidden={onClick ? true : !ariaLabel}
    />
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={className ? `sketch-stamp-btn ${className}` : "sketch-stamp-btn"}
        aria-label={ariaLabel}
        aria-pressed={ariaPressed}
        onClick={onClick}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        {vector}
      </button>
    );
  }

  return (
    <div
      className={className ? `sketch-stamp ${className}` : "sketch-stamp"}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {vector}
    </div>
  );
}
