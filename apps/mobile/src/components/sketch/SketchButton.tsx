import {
  SKETCH_SEEDS,
  SKETCH_TYPOGRAPHY,
  generateSketchRect,
  resolveButtonPreset,
  type SketchButtonVariant,
  type SketchControlState,
} from "@luckybenkyou/sketch-kit";
import { useCallback } from "react";
import { Pressable, Text, type StyleProp, type ViewStyle } from "react-native";
import { SketchSvgBox, type SketchBoxSize } from "./SketchSvgBox";

/** Props for `SketchButton`. */
interface SketchButtonProps {
  /** Visible button label. */
  readonly label: string;
  /** Semantic color and border variant (`primary`, `secondary`, `start`, or `accent`). */
  readonly variant?: SketchButtonVariant;
  /** Press handler invoked when enabled. */
  readonly onPress: () => void;
  /** Whether interaction is disabled. */
  readonly disabled?: boolean;
  /** Optional deterministic `roughjs` seed override. */
  readonly seed?: number;
  /** Optional outer container style. */
  readonly style?: StyleProp<ViewStyle>;
  /** Optional accessibility label override. */
  readonly accessibilityLabel?: string;
}

function defaultSeedForVariant(variant: SketchButtonVariant): number {
  switch (variant) {
    case "primary":
      return SKETCH_SEEDS.primaryButton;
    case "secondary":
      return SKETCH_SEEDS.secondaryButton;
    case "start":
      return SKETCH_SEEDS.startButton;
    case "accent":
      return SKETCH_SEEDS.accentButton;
  }
}

/**
 * Hand-drawn rectangular action button backed by `resolveButtonPreset` and
 * `generateSketchRect` with `Excalifont` typography.
 *
 * @param props - Button label, variant, press handler, disabled flag, and seed.
 * @returns Pressable sketchy button element.
 */
export function SketchButton({
  label,
  variant = "primary",
  onPress,
  disabled = false,
  seed,
  style,
  accessibilityLabel,
}: SketchButtonProps) {
  const resolvedSeed = seed ?? defaultSeedForVariant(variant);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={style}
    >
      {({ pressed }) => {
        const state: SketchControlState = disabled
          ? "disabled"
          : pressed
            ? "selected"
            : "idle";
        const preset = resolveButtonPreset(variant, state);
        return (
          <SketchButtonSurface
            label={label}
            preset={preset}
            seed={resolvedSeed}
            isLarge={variant === "start" || variant === "accent"}
          />
        );
      }}
    </Pressable>
  );
}

interface SketchButtonSurfaceProps {
  readonly label: string;
  readonly preset: ReturnType<typeof resolveButtonPreset>;
  readonly seed: number;
  readonly isLarge: boolean;
}

function SketchButtonSurface({
  label,
  preset,
  seed,
  isLarge,
}: SketchButtonSurfaceProps) {
  const buildPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: preset.stroke,
        fill: preset.fill,
        fillStyle: preset.fillStyle,
        strokeWidth: preset.strokeWidth,
        rounded: preset.rounded,
        seed,
      }),
    [preset, seed],
  );

  return (
    <SketchSvgBox
      buildPaths={buildPaths}
      style={{
        minHeight: isLarge ? 52 : 44,
        paddingHorizontal: isLarge ? 24 : 18,
        paddingVertical: isLarge ? 12 : 10,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
          fontSize: isLarge ? 20 : 17,
          color: preset.textColor,
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </SketchSvgBox>
  );
}
