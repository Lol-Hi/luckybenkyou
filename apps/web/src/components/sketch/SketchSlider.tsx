import {
  SKETCH_COLORS,
  SKETCH_SEEDS,
  generateSketchEllipse,
  generateSketchLine,
  generateSketchRect,
  generateSketchStepGlyph,
} from "@luckybenkyou/sketch-kit";
import { useMemo, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { SketchSvgBox } from "./SketchSvgBox.js";
import { useElementSize } from "./useElementSize.js";

/** Props for {@link SketchSlider}. */
interface SketchSliderProps {
  /** Visible label for the slider control. */
  readonly label: string;
  /** Minimum integer value (e.g. `2`). */
  readonly min: number;
  /** Maximum integer value (e.g. `15`). */
  readonly max: number;
  /** Current integer value. */
  readonly value: number;
  /** Callback invoked when the value changes via drag, keyboard, or step buttons. */
  readonly onChange: (value: number) => void;
  /** Disables interaction when `true`. */
  readonly disabled?: boolean;
  /** Optional CSS class name. */
  readonly className?: string;
}

const STEP_SIZE = 32;
const THUMB_SIZE = 20;

/**
 * Hand-drawn integer range slider with `min` and `max` labels above the track
 * ends, a draggable and keyboard-accessible `role="slider"` thumb with a live
 * count below, and sharp purple `−` / `+` step buttons disabled at bounds.
 *
 * @param props - Component props.
 */
export function SketchSlider({
  label,
  min,
  max,
  value,
  onChange,
  disabled = false,
  className,
}: SketchSliderProps) {
  const { ref: trackRef, size: trackSize } = useElementSize<HTMLDivElement>();
  const trackNodeRef = useRef<HTMLDivElement>(null);

  const clamped = Math.min(max, Math.max(min, value));
  const ratio = max > min ? (clamped - min) / (max - min) : 0;

  function updateFromClientX(clientX: number) {
    const el = trackNodeRef.current;
    if (!el || disabled) {
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const nextRatio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const nextValue = Math.round(min + nextRatio * (max - min));
    if (nextValue !== clamped) {
      onChange(nextValue);
    }
  }

  function handleTrackPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (disabled) {
      return;
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
    updateFromClientX(event.clientX);
  }

  function handleTrackPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (disabled || event.buttons === 0) {
      return;
    }
    updateFromClientX(event.clientX);
  }

  function handleThumbKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled) {
      return;
    }
    let next = clamped;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowDown":
        next = Math.max(min, clamped - 1);
        break;
      case "ArrowRight":
      case "ArrowUp":
        next = Math.min(max, clamped + 1);
        break;
      case "Home":
        next = min;
        break;
      case "End":
        next = max;
        break;
      case "PageDown":
        next = Math.max(min, clamped - 2);
        break;
      case "PageUp":
        next = Math.min(max, clamped + 2);
        break;
      default:
        return;
    }
    event.preventDefault();
    if (next !== clamped) {
      onChange(next);
    }
  }

  const trackPaths = useMemo(() => {
    if (trackSize.width <= 0 || trackSize.height <= 0) {
      return [];
    }
    const midY = trackSize.height / 2;
    const activeEndX = Math.max(0, Math.round(trackSize.width * ratio));

    const baseLine = generateSketchLine({
      x1: 0,
      y1: midY,
      x2: trackSize.width,
      y2: midY,
      stroke: disabled ? SKETCH_COLORS.disabledStroke : SKETCH_COLORS.purpleFillLight,
      strokeWidth: 4,
      seed: SKETCH_SEEDS.sliderTrack,
    });

    const activeLine =
      activeEndX > 2
        ? generateSketchLine({
            x1: 0,
            y1: midY,
            x2: activeEndX,
            y2: midY,
            stroke: disabled ? SKETCH_COLORS.disabledStroke : SKETCH_COLORS.purpleStroke,
            strokeWidth: 4,
            seed: SKETCH_SEEDS.sliderTrack + 1,
          })
        : [];

    return [...baseLine, ...activeLine];
  }, [trackSize.width, trackSize.height, ratio, disabled]);

  const thumbPaths = useMemo(
    () =>
      generateSketchEllipse({
        cx: THUMB_SIZE / 2,
        cy: THUMB_SIZE / 2,
        width: THUMB_SIZE - 2,
        height: THUMB_SIZE - 2,
        stroke: disabled ? SKETCH_COLORS.disabledStroke : SKETCH_COLORS.purpleStroke,
        fill: disabled ? SKETCH_COLORS.disabledFill : SKETCH_COLORS.purpleTrack,
        fillStyle: "solid",
        strokeWidth: 2,
        seed: SKETCH_SEEDS.sliderThumb,
      }),
    [disabled],
  );

  const minusDisabled = disabled || clamped <= min;
  const plusDisabled = disabled || clamped >= max;

  const minusPaths = useMemo(() => {
    const stroke = minusDisabled
      ? SKETCH_COLORS.disabledStroke
      : SKETCH_COLORS.purpleStroke;
    return [
      ...generateSketchRect({
        width: STEP_SIZE,
        height: STEP_SIZE,
        stroke,
        fill: SKETCH_COLORS.transparent,
        fillStyle: "none",
        rounded: false,
        seed: SKETCH_SEEDS.sliderStep,
      }),
      ...generateSketchStepGlyph({
        symbol: "minus",
        width: 14,
        height: 14,
        x: (STEP_SIZE - 14) / 2,
        y: (STEP_SIZE - 14) / 2,
        stroke,
        strokeWidth: 2.5,
        seed: SKETCH_SEEDS.sliderStep + 1,
      }),
    ];
  }, [minusDisabled]);

  const plusPaths = useMemo(() => {
    const stroke = plusDisabled
      ? SKETCH_COLORS.disabledStroke
      : SKETCH_COLORS.purpleStroke;
    return [
      ...generateSketchRect({
        width: STEP_SIZE,
        height: STEP_SIZE,
        stroke,
        fill: SKETCH_COLORS.transparent,
        fillStyle: "none",
        rounded: false,
        seed: SKETCH_SEEDS.sliderStep + 2,
      }),
      ...generateSketchStepGlyph({
        symbol: "plus",
        width: 14,
        height: 14,
        x: (STEP_SIZE - 14) / 2,
        y: (STEP_SIZE - 14) / 2,
        stroke,
        strokeWidth: 2.5,
        seed: SKETCH_SEEDS.sliderStep + 3,
      }),
    ];
  }, [plusDisabled]);

  const percent = `${ratio * 100}%`;

  return (
    <div className={className ? `sketch-slider ${className}` : "sketch-slider"}>
      <span className="sketch-slider__label">{label}</span>

      <div className="sketch-slider__row">
        <button
          type="button"
          className="sketch-slider__step"
          disabled={minusDisabled}
          aria-label="Decrease quiz length"
          style={{ width: STEP_SIZE, height: STEP_SIZE }}
          onClick={() => onChange(Math.max(min, clamped - 1))}
        >
          <SketchSvgBox width={STEP_SIZE} height={STEP_SIZE} paths={minusPaths} />
        </button>

        <div className="sketch-slider__track-wrap">
          <div className="sketch-slider__bounds" aria-hidden="true">
            <span>{min}</span>
            <span>{max}</span>
          </div>

          <div
            ref={(node) => {
              trackRef.current = node;
              trackNodeRef.current = node;
            }}
            className="sketch-slider__track"
            onPointerDown={handleTrackPointerDown}
            onPointerMove={handleTrackPointerMove}
          >
            <SketchSvgBox
              width={trackSize.width}
              height={trackSize.height}
              paths={trackPaths}
            />

            <div
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label={label}
              aria-valuemin={min}
              aria-valuemax={max}
              aria-valuenow={clamped}
              aria-disabled={disabled || undefined}
              className="sketch-slider__thumb"
              style={{ left: percent }}
              onKeyDown={handleThumbKeyDown}
            >
              <SketchSvgBox
                width={THUMB_SIZE}
                height={THUMB_SIZE}
                paths={thumbPaths}
              />
              <span className="sketch-slider__value" aria-hidden="true">
                {clamped}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="sketch-slider__step"
          disabled={plusDisabled}
          aria-label="Increase quiz length"
          style={{ width: STEP_SIZE, height: STEP_SIZE }}
          onClick={() => onChange(Math.min(max, clamped + 1))}
        >
          <SketchSvgBox width={STEP_SIZE} height={STEP_SIZE} paths={plusPaths} />
        </button>
      </div>
    </div>
  );
}
