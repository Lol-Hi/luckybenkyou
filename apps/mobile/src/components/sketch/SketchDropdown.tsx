import {
  SKETCH_COLORS,
  SKETCH_SEEDS,
  SKETCH_STROKE,
  SKETCH_TYPOGRAPHY,
  generateSketchChevron,
  generateSketchRect,
  hashSeed,
  resolveDropdownPreset,
  type SketchDropdownState,
} from "@luckybenkyou/sketch-kit";
import { useCallback, useRef, useState, type ComponentRef } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { SketchSvgBox, type SketchBoxSize } from "./SketchSvgBox";

/** Single selectable option inside `SketchDropdown`. */
interface SketchDropdownOption<T extends string> {
  /** Option value passed to `onSelect`. */
  readonly value: T;
  /** Visible option label. */
  readonly label: string;
}

/** Props for `SketchDropdown`. */
interface SketchDropdownProps<T extends string> {
  /** Optional field label rendered above the dropdown trigger. */
  readonly label?: string;
  /** Currently selected option value. */
  readonly value: T;
  /** Available options displayed in the anchored overlay menu. */
  readonly options: readonly SketchDropdownOption<T>[];
  /** Selection callback invoked when the user chooses an option. */
  readonly onSelect: (value: T) => void;
  /** Whether the dropdown is disabled. */
  readonly disabled?: boolean;
  /** Optional deterministic seed key. */
  readonly seedKey?: string;
}

interface AnchorRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Hand-drawn dropdown control that measures its trigger via `measureInWindow`
 * and renders its menu inside a transparent `<Modal>` as an anchored floating
 * overlay beneath the trigger with outside-tap dismissal.
 *
 * @typeParam T - String union type for option values.
 * @param props - Field label, selected value, options list, callback, and disabled flag.
 * @returns Labeled dropdown trigger and modal overlay menu.
 */
export function SketchDropdown<T extends string>({
  label,
  value,
  options,
  onSelect,
  disabled = false,
  seedKey,
}: SketchDropdownProps<T>) {
  const triggerRef = useRef<ComponentRef<typeof View>>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);

  const seed = seedKey ? hashSeed(seedKey) : SKETCH_SEEDS.dropdown;
  const state: SketchDropdownState = disabled
    ? "disabled"
    : isOpen
      ? "open"
      : "idle";
  const preset = resolveDropdownPreset(state);

  const selectedOption = options.find((opt) => opt.value === value);
  const displayLabel = selectedOption?.label ?? value;

  const buildTriggerPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: preset.borderStroke,
        fill: SKETCH_COLORS.paperBg,
        fillStyle: "solid",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: preset.rounded,
        seed,
      }),
    [preset.borderStroke, preset.rounded, seed],
  );

  const buildChevronButtonPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: preset.borderStroke,
        fill: preset.chevronButtonFill,
        fillStyle: preset.chevronButtonFillStyle,
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: false,
        seed: seed + 1,
      }),
    [preset, seed],
  );

  const buildMenuPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: SKETCH_COLORS.purpleStroke,
        fill: SKETCH_COLORS.paperBg,
        fillStyle: "solid",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: false,
        seed: SKETCH_SEEDS.dropdownMenu,
      }),
    [],
  );

  function handleOpen() {
    if (disabled) {
      return;
    }
    triggerRef.current?.measureInWindow((x, y, width, height) => {
      setAnchor({ x, y, width, height });
      setIsOpen(true);
    });
  }

  const chevronPaths = generateSketchChevron({
    width: 14,
    height: 8,
    x: 0,
    y: 0,
    direction: isOpen ? "up" : "down",
    stroke: preset.chevronColor,
    strokeWidth: 2,
    seed: seed + 2,
  });

  return (
    <View style={{ gap: 6 }}>
      {label && (
        <Text
          style={{
            fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
            fontSize: 16,
            color: SKETCH_COLORS.ink,
          }}
        >
          {label}
        </Text>
      )}

      <View ref={triggerRef} collapsable={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label ? `${label}: ${displayLabel}` : displayLabel}
          accessibilityState={{ disabled, expanded: isOpen }}
          disabled={disabled}
          onPress={handleOpen}
        >
          <SketchSvgBox
            buildPaths={buildTriggerPaths}
            style={{
              minHeight: 42,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingLeft: 12,
              paddingRight: 4,
              paddingVertical: 4,
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                fontSize: 17,
                color: preset.textColor,
              }}
            >
              {displayLabel}
            </Text>

            <SketchSvgBox
              buildPaths={buildChevronButtonPaths}
              style={{
                width: 32,
                height: 32,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Svg width={18} height={12} viewBox="-2 -2 18 12" pointerEvents="none">
                {chevronPaths.map((path, index) => (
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
            </SketchSvgBox>
          </SketchSvgBox>
        </Pressable>
      </View>

      <Modal
        transparent
        visible={isOpen && anchor !== null}
        animationType="none"
        onRequestClose={() => setIsOpen(false)}
      >
        <Pressable
          style={{ flex: 1 }}
          onPress={() => setIsOpen(false)}
          accessibilityLabel="Close menu"
        >
          {anchor && (
            <View
              style={{
                position: "absolute",
                top: anchor.y + anchor.height + 4,
                left: anchor.x,
                width: anchor.width,
              }}
              onStartShouldSetResponder={() => true}
            >
              <SketchSvgBox
                buildPaths={buildMenuPaths}
                style={{
                  paddingVertical: 4,
                  paddingHorizontal: 4,
                }}
              >
                {options.map((option) => {
                  const isSelected = option.value === value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="menuitem"
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => {
                        onSelect(option.value);
                        setIsOpen(false);
                      }}
                      style={({ pressed }) => ({
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        backgroundColor:
                          isSelected || pressed
                            ? SKETCH_COLORS.purpleFillLight
                            : SKETCH_COLORS.transparent,
                      })}
                    >
                      <Text
                        style={{
                          fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                          fontSize: 17,
                          color: SKETCH_COLORS.ink,
                        }}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </SketchSvgBox>
            </View>
          )}
        </Pressable>
      </Modal>
    </View>
  );
}
