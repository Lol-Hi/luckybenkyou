import { SKETCH_STROKE, type SketchPath } from "@luckybenkyou/sketch-kit";
import { useMemo, useState, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";

/** Dimensions reported by `onLayout` for sketch path generation. */
export interface SketchBoxSize {
  /** Measured width in density-independent pixels. */
  readonly width: number;
  /** Measured height in density-independent pixels. */
  readonly height: number;
}

/** Props for `SketchSvgBox`. */
interface SketchSvgBoxProps {
  /** Callback returning deterministic `roughjs` paths for the measured size. */
  readonly buildPaths: (size: SketchBoxSize) => readonly SketchPath[];
  /** Optional content rendered above the sketchy SVG layer. */
  readonly children?: ReactNode;
  /** Container style applied to the outer `View`. */
  readonly style?: StyleProp<ViewStyle>;
  /** Extra SVG viewport padding to prevent rough stroke clipping (defaults to 6px). */
  readonly bleedPadding?: number;
}

/**
 * Measures its layout bounds via `onLayout`, skips SVG rendering until both
 * dimensions are positive, and draws `roughjs` paths inside a bleed-padded `<Svg>`.
 *
 * @param props - Path builder, optional children, container style, and bleed padding.
 * @returns Container `View` with an underlying sketchy `<Svg>` overlay.
 */
export function SketchSvgBox({
  buildPaths,
  children,
  style,
  bleedPadding = SKETCH_STROKE.bleedPadding,
}: SketchSvgBoxProps) {
  const [size, setSize] = useState<SketchBoxSize>({ width: 0, height: 0 });

  const paths = useMemo(() => {
    if (size.width <= 0 || size.height <= 0) {
      return [];
    }
    return buildPaths(size);
  }, [buildPaths, size]);

  const svgWidth = size.width + bleedPadding * 2;
  const svgHeight = size.height + bleedPadding * 2;

  return (
    <View
      style={style}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize((prev) =>
          prev.width === width && prev.height === height
            ? prev
            : { width, height },
        );
      }}
    >
      {size.width > 0 && size.height > 0 && (
        <Svg
          pointerEvents="none"
          width={svgWidth}
          height={svgHeight}
          viewBox={`${-bleedPadding} ${-bleedPadding} ${svgWidth} ${svgHeight}`}
          style={{
            position: "absolute",
            left: -bleedPadding,
            top: -bleedPadding,
          }}
        >
          {paths.map((path, index) => (
            <Path
              key={`${index}-${path.stroke}-${path.fill}`}
              d={path.d}
              stroke={path.stroke}
              strokeWidth={path.strokeWidth}
              fill={path.fill}
              strokeLinecap={path.strokeLinecap ?? "round"}
              strokeLinejoin={path.strokeLinejoin ?? "round"}
            />
          ))}
        </Svg>
      )}
      {children}
    </View>
  );
}
