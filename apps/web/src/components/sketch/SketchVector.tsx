import {
  SKETCH_TYPOGRAPHY,
  type SketchVectorAsset,
} from "@luckybenkyou/sketch-kit";
import type { SVGAttributes } from "react";

/** Props for {@link SketchVector}. */
interface SketchVectorProps {
  /** Extracted Excalidraw vector asset from `@luckybenkyou/sketch-kit`. */
  readonly asset: SketchVectorAsset;
  /** Optional override color for paths whose role is `"clover"`. */
  readonly cloverColor?: string;
  /** Rendered SVG width attribute or CSS value; defaults to `asset.width`. */
  readonly width?: number | string;
  /** Rendered SVG height attribute or CSS value; defaults to `asset.height`. */
  readonly height?: number | string;
  /** Optional CSS class name for the SVG element. */
  readonly className?: string;
  /** Accessible label for non-decorative vector graphics. */
  readonly ariaLabel?: string;
  /** Marks the graphic decorative when `true`. */
  readonly ariaHidden?: boolean;
}

/**
 * Renders a static {@link SketchVectorAsset} as a clean inline `<svg>`,
 * supporting `fillRule`, `transform`, rotated `<text>` labels, and optional
 * `"clover"` path color tinting.
 *
 * @param props - Component props.
 */
export function SketchVector({
  asset,
  cloverColor,
  width = asset.width,
  height = asset.height,
  className,
  ariaLabel,
  ariaHidden,
}: SketchVectorProps) {
  const isDecorative = ariaHidden ?? !ariaLabel;

  return (
    <svg
      viewBox={asset.viewBox}
      width={width}
      height={height}
      className={className}
      role={isDecorative ? undefined : "img"}
      aria-label={isDecorative ? undefined : ariaLabel}
      aria-hidden={isDecorative ? true : undefined}
    >
      {asset.paths.map((path, index) => {
        const isClover = path.role === "clover" && cloverColor !== undefined;
        const fill = isClover && path.fill !== "none" ? cloverColor : path.fill;
        const stroke =
          isClover && path.stroke !== "none" ? cloverColor : path.stroke;

        return (
          <path
            key={index}
            d={path.d}
            stroke={stroke}
            strokeWidth={path.strokeWidth}
            fill={fill}
            fillRule={path.fillRule}
            transform={path.transform}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}
      {asset.texts.map((text, index) => {
        const transform =
          text.transform ??
          (text.rotationDeg !== 0
            ? `rotate(${text.rotationDeg} ${text.x} ${text.y})`
            : undefined);

        return (
          <text
            key={index}
            x={text.x}
            y={text.y}
            fontSize={text.fontSize}
            fill={text.color}
            textAnchor={
              text.textAnchor as SVGAttributes<SVGTextElement>["textAnchor"]
            }
            dominantBaseline={
              text.dominantBaseline as SVGAttributes<SVGTextElement>["dominantBaseline"]
            }
            transform={transform}
            fontFamily={SKETCH_TYPOGRAPHY.fontFamilyWeb}
            fontWeight="700"
          >
            {text.content}
          </text>
        );
      })}
    </svg>
  );
}
