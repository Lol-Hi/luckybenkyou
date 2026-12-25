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
  type SketchFillStyle,
} from "@luckybenkyou/sketch-kit";
import { useCallback, useRef, useState, type ComponentRef } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { SketchSvgBox, type SketchBoxSize } from "./SketchSvgBox";

const TRIGGER_HEIGHT = 42;
const CHEVRON_BOX_SIZE = 42;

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
    (size: SketchBoxSize) => {
      const outer = generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: preset.borderStroke,
        fill: SKETCH_COLORS.paperBg,
        fillStyle: "solid",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: preset.rounded,
        seed,
      });

      const chevronBoxSize = Math.min(size.height, CHEVRON_BOX_SIZE);
      const chevronX = Math.max(0, size.width - chevronBoxSize);
      const chevronBox = generateSketchRect({
        width: chevronBoxSize,
        height: size.height,
        x: chevronX,
        y: 0,
        stroke: preset.borderStroke,
        fill: preset.chevronButtonFill,
        fillStyle: preset.chevronButtonFillStyle,
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: false,
        seed: seed + 1,
      });

      const chevronGlyph = generateSketchChevron({
        width: 14,
        height: 8,
        x: chevronX + (chevronBoxSize - 14) / 2,
        y: (size.height - 8) / 2,
        direction: isOpen ? "up" : "down",
        stroke: preset.chevronColor,
        strokeWidth: 2.25,
        seed: seed + 2,
      });

      return [...outer, ...chevronBox, ...chevronGlyph];
    },
    [preset, isOpen, seed],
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
              height: TRIGGER_HEIGHT,
              flexDirection: "row",
              alignItems: "center",
              paddingLeft: 12,
              paddingRight: CHEVRON_BOX_SIZE + 8,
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
                    >
                      {({ pressed }) => (
                        <SketchDropdownItem
                          optionValue={option.value}
                          label={option.label}
                          isHighlighted={isSelected || pressed}
                          highlightFill={preset.optionHoverFill}
                          highlightFillStyle={preset.optionHoverFillStyle}
                        />
                      )}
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

interface SketchDropdownItemProps {
  readonly optionValue: string;
  readonly label: string;
  readonly isHighlighted: boolean;
  readonly highlightFill: string;
  readonly highlightFillStyle: SketchFillStyle;
}

function SketchDropdownItem({
  optionValue,
  label,
  isHighlighted,
  highlightFill,
  highlightFillStyle,
}: SketchDropdownItemProps) {
  const buildHighlightPaths = useCallback(
    (size: SketchBoxSize) => {
      if (!isHighlighted) {
        return [];
      }
      return generateSketchRect({
        width: size.width,
        height: size.height,
        stroke: "none",
        fill: highlightFill,
        fillStyle: highlightFillStyle,
        strokeWidth: 0,
        rounded: false,
        seed: hashSeed(`dropdown-item-${optionValue}`),
      });
    },
    [isHighlighted, highlightFill, highlightFillStyle, optionValue],
  );

  return (
    <SketchSvgBox
      bleedPadding={2}
      buildPaths={buildHighlightPaths}
      style={{
        paddingHorizontal: 10,
        paddingVertical: 8,
      }}
    >
      <Text
        style={{
          fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
          fontSize: 17,
          color: SKETCH_COLORS.ink,
        }}
      >
        {label}
      </Text>
    </SketchSvgBox>
  );
}
