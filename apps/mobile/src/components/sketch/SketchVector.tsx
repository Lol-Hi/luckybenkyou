import {
  SKETCH_TYPOGRAPHY,
  type SketchVectorAsset,
} from "@luckybenkyou/sketch-kit";
import Svg, { Path, Text as SvgText } from "react-native-svg";

/** Props for `SketchVector`. */
interface SketchVectorProps {
  /** Static vector asset exported by `@luckybenkyou/sketch-kit`. */
  readonly asset: SketchVectorAsset;
  /** Rendered width in dp; scales proportionally from `height` if omitted. */
  readonly width?: number;
  /** Rendered height in dp; scales proportionally from `width` if omitted. */
  readonly height?: number;
  /** Optional fill override applied to paths whose role is `"clover"`. */
  readonly cloverColor?: string;
}

/**
 * Renders a static `@luckybenkyou/sketch-kit` vector asset (`APP_LOGO_*`,
 * `CLOVER_SPRITE_ASSET`, or answer stamps) using `react-native-svg` with
 * optional clover tinting and `Excalifont` text labels.
 *
 * @param props - Vector asset, dimensions, and optional clover tint color.
 * @returns Scaled `<Svg>` element.
 */
export function SketchVector({
  asset,
  width,
  height,
  cloverColor,
}: SketchVectorProps) {
  const aspect = asset.height > 0 ? asset.width / asset.height : 1;
  const resolvedWidth =
    width ?? (height !== undefined ? height * aspect : asset.width);
  const resolvedHeight =
    height ?? (width !== undefined ? width / aspect : asset.height);

  return (
    <Svg
      width={resolvedWidth}
      height={resolvedHeight}
      viewBox={asset.viewBox}
      pointerEvents="none"
    >
      {asset.paths.map((path, index) => {
        const fill =
          cloverColor !== undefined && path.role === "clover"
            ? cloverColor
            : path.fill;
        return (
          <Path
            key={`${index}-${path.role}`}
            d={path.d}
            stroke={path.stroke}
            strokeWidth={path.strokeWidth}
            fill={fill}
            fillRule={path.fillRule}
            transform={path.transform}
          />
        );
      })}
      {asset.texts.map((text, index) => (
        <SvgText
          key={`${index}-${text.content}`}
          x={text.x}
          y={text.y}
          fontSize={text.fontSize}
          fontFamily={SKETCH_TYPOGRAPHY.fontFamilyMobile}
          fill={text.color}
          textAnchor={
            (text.textAnchor as "start" | "middle" | "end" | undefined) ??
            "middle"
          }
          alignmentBaseline="central"
          transform={
            text.transform ??
            (text.rotationDeg !== 0
              ? `rotate(${text.rotationDeg} ${text.x} ${text.y})`
              : undefined)
          }
        >
          {text.content}
        </SvgText>
      ))}
    </Svg>
  );
}
