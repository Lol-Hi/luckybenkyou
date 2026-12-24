import {
  SKETCH_COLORS,
  SKETCH_SEEDS,
  SKETCH_STROKE,
  SKETCH_TYPOGRAPHY,
  generateSketchRect,
  resolveSwitchPreset,
  type SketchSwitchState,
} from "@luckybenkyou/sketch-kit";
import { useCallback } from "react";
import { Pressable, Text, View } from "react-native";
import { SketchSvgBox, type SketchBoxSize } from "./SketchSvgBox";

/** Props for `SketchSwitch`. */
interface SketchSwitchProps {
  /** Current boolean state. */
  readonly value: boolean;
  /** Callback invoked with the toggled value when pressed. */
  readonly onValueChange: (nextValue: boolean) => void;
  /** Whether interaction is disabled. */
  readonly disabled?: boolean;
  /** Label rendered when active (defaults to `"ON"`). */
  readonly onLabel?: string;
  /** Label rendered when inactive (defaults to `"OFF"`). */
  readonly offLabel?: string;
  /** Accessible label for screen readers. */
  readonly accessibilityLabel: string;
}

const TRACK_WIDTH = 74;
const TRACK_HEIGHT = 32;
const THUMB_WIDTH = 34;
const THUMB_HEIGHT = 24;

/**
 * Hand-drawn toggle switch with sliding sketchy thumb and customizable state
 * labels (`ON`/`OFF` or `EN`/`日`).
 *
 * @param props - Value, change handler, disabled flag, labels, and accessibility label.
 * @returns Pressable sketchy toggle switch.
 */
export function SketchSwitch({
  value,
  onValueChange,
  disabled = false,
  onLabel = "ON",
  offLabel = "OFF",
  accessibilityLabel,
}: SketchSwitchProps) {
  const state: SketchSwitchState = disabled
    ? "disabled"
    : value
      ? "active"
      : "inactive";
  const preset = resolveSwitchPreset(state);

  const buildTrackPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: preset.trackStroke,
        fill: preset.trackFill,
        fillStyle: "solid",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: preset.rounded,
        cornerRadius: 14,
        seed: SKETCH_SEEDS.switchTrack,
      }),
    [preset],
  );

  const buildThumbPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: preset.thumbStroke,
        fill: preset.thumbFill,
        fillStyle: "solid",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: preset.rounded,
        cornerRadius: 10,
        seed: SKETCH_SEEDS.switchThumb,
      }),
    [preset],
  );

  const isRight = preset.thumbPosition === "right";
  const statusText = value ? onLabel : offLabel;

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      hitSlop={6}
    >
      <SketchSvgBox
        buildPaths={buildTrackPaths}
        style={{
          width: TRACK_WIDTH,
          height: TRACK_HEIGHT,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 4,
          justifyContent: isRight ? "flex-end" : "flex-start",
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: isRight ? 8 : undefined,
            right: isRight ? undefined : 8,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            style={{
              fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
              fontSize: 12,
              color: preset.thumbTextColor,
            }}
          >
            {statusText}
          </Text>
        </View>

        <SketchSvgBox
          buildPaths={buildThumbPaths}
          style={{
            width: THUMB_WIDTH,
            height: THUMB_HEIGHT,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {disabled && (
            <Text
              style={{
                fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                fontSize: 10,
                color: SKETCH_COLORS.disabledText,
              }}
            >
              {statusText}
            </Text>
          )}
        </SketchSvgBox>
      </SketchSvgBox>
    </Pressable>
  );
}
