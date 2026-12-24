import { SKETCH_COLORS, SKETCH_TYPOGRAPHY } from "@luckybenkyou/sketch-kit";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Line } from "react-native-svg";

/** Props for `RuledPaperBackground`. */
interface RuledPaperBackgroundProps {
  /** Screen content rendered above the ruled-notebook lines. */
  readonly children: ReactNode;
}

/**
 * Full-screen warm cream (`#fff9db`) ruled-notebook surface with horizontal
 * cyan (`#3bc9db`) lines spaced at the mobile 28dp pitch inside safe-area bounds.
 *
 * @param props - Component props containing child elements.
 * @returns Safe-area ruled-notebook container.
 */
export function RuledPaperBackground({ children }: RuledPaperBackgroundProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const pitch = SKETCH_TYPOGRAPHY.ruledLinePitchMobile;

  const lineYs: number[] = [];
  if (size.height > 0) {
    for (let y = pitch; y < size.height; y += pitch) {
      lineYs.push(y);
    }
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: SKETCH_COLORS.paperBg }}
      edges={["top", "bottom", "left", "right"]}
    >
      <View
        style={{ flex: 1 }}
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
            width={size.width}
            height={size.height}
            style={StyleSheet.absoluteFill}
          >
            {lineYs.map((y) => (
              <Line
                key={y}
                x1={0}
                y1={y}
                x2={size.width}
                y2={y}
                stroke={SKETCH_COLORS.ruledLine}
                strokeWidth={1}
                strokeOpacity={0.45}
              />
            ))}
          </Svg>
        )}
        {children}
      </View>
    </SafeAreaView>
  );
}
