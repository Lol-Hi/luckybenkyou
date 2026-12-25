import {
  SKETCH_SEEDS,
  SKETCH_STROKE,
  SKETCH_TYPOGRAPHY,
  generateSketchRect,
  generateSketchX,
  hashSeed,
  resolveCheckboxPreset,
  type SketchControlState,
} from "@luckybenkyou/sketch-kit";
import { useCallback } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { SketchSvgBox, type SketchBoxSize } from "./SketchSvgBox";

/** Props for `SketchCheckbox`. */
interface SketchCheckboxProps {
  /** Visible checkbox label. */
  readonly label: string;
  /** Whether the checkbox is checked. */
  readonly checked: boolean;
  /** Press handler invoked with the toggled boolean value. */
  readonly onChange: (nextChecked: boolean) => void;
  /** Whether the checkbox is disabled. */
  readonly disabled?: boolean;
  /** Optional deterministic seed key. */
  readonly seedKey?: string;
}

const BOX_SIZE = 24;

/**
 * Hand-drawn rounded checkbox with a red sketchy X overlay when checked.
 *
 * @param props - Label, checked state, change callback, disabled flag, and seed key.
 * @returns Accessible pressable checkbox row.
 */
export function SketchCheckbox({
  label,
  checked,
  onChange,
  disabled = false,
  seedKey,
}: SketchCheckboxProps) {
  const seed = seedKey ? hashSeed(seedKey) : SKETCH_SEEDS.checkbox;
  const state: SketchControlState = disabled
    ? "disabled"
    : checked
      ? "selected"
      : "idle";
  const preset = resolveCheckboxPreset(state);

  const buildBoxPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: preset.boxStroke,
        fill: preset.boxFill,
        fillStyle: preset.boxFillStyle,
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: preset.rounded,
        cornerRadius: 6,
        seed,
      }),
    [preset, seed],
  );

  const crossPaths = preset.showCross
    ? generateSketchX({
        width: BOX_SIZE - 8,
        height: BOX_SIZE - 8,
        x: 4,
        y: 4,
        stroke: preset.crossStroke,
        strokeWidth: 2.5,
        roughness: preset.crossRoughness,
        seed: seed + 1,
      })
    : [];

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 6,
      }}
    >
      <SketchSvgBox
        buildPaths={buildBoxPaths}
        style={{
          width: BOX_SIZE,
          height: BOX_SIZE,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {preset.showCross && (
          <View pointerEvents="none">
            <Svg width={BOX_SIZE} height={BOX_SIZE}>
              {crossPaths.map((path, index) => (
                <Path
                  key={index}
                  d={path.d}
                  stroke={path.stroke}
                  strokeWidth={path.strokeWidth}
                  fill={path.fill}
                  strokeLinecap={path.strokeLinecap ?? "round"}
                  strokeLinejoin={path.strokeLinejoin ?? "round"}
                />
              ))}
            </Svg>
          </View>
        )}
      </SketchSvgBox>
      <Text
        style={{
          fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
          fontSize: 18,
          color: preset.labelColor,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
