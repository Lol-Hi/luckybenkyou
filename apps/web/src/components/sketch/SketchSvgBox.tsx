import { SKETCH_STROKE, type SketchPath } from "@luckybenkyou/sketch-kit";

/** Props for {@link SketchSvgBox}. */
interface SketchSvgBoxProps {
  /** Measured width of the host element in pixels. */
  readonly width: number;
  /** Measured height of the host element in pixels. */
  readonly height: number;
  /** Generated roughjs paths to render inside the overlay SVG. */
  readonly paths: readonly SketchPath[];
  /** Extra viewBox bleed padding in pixels; defaults to `SKETCH_STROKE.bleedPadding`. */
  readonly bleed?: number;
  /** Optional CSS class name for the SVG element. */
  readonly className?: string;
}

/**
 * Renders an absolutely positioned `<svg>` overlay of roughjs paths with
 * viewBox bleed padding so hand-drawn jitter never clips at element edges.
 * Returns `null` when `width` or `height` is zero to avoid initial-mount flicker.
 *
 * @param props - Component props.
 */
export function SketchSvgBox({
  width,
  height,
  paths,
  bleed = SKETCH_STROKE.bleedPadding,
  className,
}: SketchSvgBoxProps) {
  if (width <= 0 || height <= 0 || paths.length === 0) {
    return null;
  }

  return (
    <svg
      aria-hidden="true"
      className={className ? `sketch-svg-overlay ${className}` : "sketch-svg-overlay"}
      viewBox={`${-bleed} ${-bleed} ${width + bleed * 2} ${height + bleed * 2}`}
      width={width + bleed * 2}
      height={height + bleed * 2}
      style={{
        position: "absolute",
        inset: `-${bleed}px`,
        pointerEvents: "none",
        overflow: "visible",
      }}
    >
      {paths.map((path, index) => (
        <path
          key={index}
          d={path.d}
          stroke={path.stroke}
          strokeWidth={path.strokeWidth}
          fill={path.fill}
          strokeLinecap={path.strokeLinecap ?? "round"}
          strokeLinejoin={path.strokeLinejoin ?? "round"}
        />
      ))}
    </svg>
  );
}
