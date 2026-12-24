import {
  CLOVER_SPRITE_ASSET,
  SKETCH_SEEDS,
  generateSketchLeftArrow,
  generateSketchRect,
  generateSketchX,
  resolveIconButtonPreset,
  type SketchControlState,
  type SketchIconButtonKind,
} from "@luckybenkyou/sketch-kit";
import { useCallback } from "react";
import { Pressable } from "react-native";
import Svg, { Path } from "react-native-svg";
import { SketchSvgBox, type SketchBoxSize } from "./SketchSvgBox";
import { SketchVector } from "./SketchVector";

/** Props for `SketchIconButton`. */
interface SketchIconButtonProps {
  /** Icon role (`close`, `back`, or `settings`). */
  readonly kind: SketchIconButtonKind;
  /** Press handler invoked when enabled. */
  readonly onPress: () => void;
  /** Whether interaction is disabled. */
  readonly disabled?: boolean;
  /** Square button side length in dp (defaults to `42`). */
  readonly size?: number;
  /** Accessible label describing the button action. */
  readonly accessibilityLabel: string;
}

function seedForKind(kind: SketchIconButtonKind): number {
  switch (kind) {
    case "close":
      return SKETCH_SEEDS.closeButton;
    case "back":
      return SKETCH_SEEDS.backButton;
    case "settings":
      return SKETCH_SEEDS.settingsButton;
  }
}

/**
 * Square sharp-cornered sketchy icon button for `close` (red X), `back`
 * (purple ←), and `settings` (green clover) actions.
 *
 * @param props - Icon kind, press handler, disabled flag, size, and accessibility label.
 * @returns Pressable square sketchy icon button.
 */
export function SketchIconButton({
  kind,
  onPress,
  disabled = false,
  size = 42,
  accessibilityLabel,
}: SketchIconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
    >
      {({ pressed }) => {
        const state: SketchControlState = disabled
          ? "disabled"
          : pressed
            ? "selected"
            : "idle";
        const preset = resolveIconButtonPreset(kind, state);
        return (
          <SketchIconButtonSurface
            kind={kind}
            preset={preset}
            size={size}
          />
        );
      }}
    </Pressable>
  );
}

interface SketchIconButtonSurfaceProps {
  readonly kind: SketchIconButtonKind;
  readonly preset: ReturnType<typeof resolveIconButtonPreset>;
  readonly size: number;
}

function SketchIconButtonSurface({
  kind,
  preset,
  size,
}: SketchIconButtonSurfaceProps) {
  const seed = seedForKind(kind);

  const buildPaths = useCallback(
    (boxSize: SketchBoxSize) =>
      generateSketchRect({
        width: boxSize.width,
        height: boxSize.height,
        stroke: preset.stroke,
        fill: preset.fill,
        fillStyle: preset.fillStyle,
        strokeWidth: preset.strokeWidth,
        rounded: preset.rounded,
        seed,
      }),
    [preset, seed],
  );

  const glyphSize = Math.round(size * 0.48);
  const glyphPaths =
    kind === "close"
      ? generateSketchX({
          width: glyphSize,
          height: glyphSize,
          stroke: preset.iconColor,
          strokeWidth: 2.5,
          seed: seed + 10,
        })
      : kind === "back"
        ? generateSketchLeftArrow({
            width: glyphSize,
            height: glyphSize,
            stroke: preset.iconColor,
            strokeWidth: 2.5,
            seed: seed + 10,
          })
        : [];

  return (
    <SketchSvgBox
      buildPaths={buildPaths}
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {kind === "settings" ? (
        <SketchVector
          asset={CLOVER_SPRITE_ASSET}
          width={Math.round(size * 0.58)}
          height={Math.round(size * 0.58)}
          cloverColor={preset.iconColor}
        />
      ) : (
        <Svg
          width={glyphSize + 6}
          height={glyphSize + 6}
          viewBox={`-3 -3 ${glyphSize + 6} ${glyphSize + 6}`}
          pointerEvents="none"
        >
          {glyphPaths.map((path, index) => (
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
      )}
    </SketchSvgBox>
  );
}
