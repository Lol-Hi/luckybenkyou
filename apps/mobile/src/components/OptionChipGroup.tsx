import { Pressable, Text, View } from "react-native";
import type { ThemeColors } from "../theme/colors";

/**
 * Single selectable chip option with a typed value and display label.
 *
 * @typeParam T - String union or literal type for the option value.
 */
interface OptionChipItem<T extends string> {
  /** Underlying option value passed to selection callbacks. */
  readonly value: T;
  /** Human-readable chip label. */
  readonly label: string;
}

/**
 * Props for `OptionChipGroup`.
 *
 * @typeParam T - String union or literal type for option values.
 */
interface OptionChipGroupProps<T extends string> {
  /** Section heading displayed above the chip list. */
  readonly title: string;
  /** Ordered chip options to render. */
  readonly options: readonly OptionChipItem<T>[];
  /** Predicate returning whether a given option value is currently selected. */
  readonly isSelected: (value: T) => boolean;
  /** Called with the option value when a chip is pressed. */
  readonly onSelect: (value: T) => void;
  /** Accessibility role reflecting single-select (`"radio"`) or multi-select (`"checkbox"`) behavior. */
  readonly role: "radio" | "checkbox";
  /** Active theme color palette. */
  readonly colors: ThemeColors;
  /** Reduces chip padding and font size for dense option lists (defaults to `false`). */
  readonly compact?: boolean;
  /** Optional header action rendered opposite the group title (e.g., Select all / Clear all). */
  readonly headerAction?: {
    /** Action button label. */
    readonly label: string;
    /** Callback invoked when the action button is pressed. */
    readonly onPress: () => void;
  };
  /** Optional inline validation error displayed below the chip group. */
  readonly error?: string | null;
}

/**
 * Wrapping group of selectable chips supporting single-select (`"radio"`) and
 * multi-select (`"checkbox"`) accessibility semantics.
 *
 * @typeParam T - String union or literal type for option values.
 * @param props - Group title, options, selection callbacks, role, and theme colors.
 * @returns Labeled wrapping chip group element.
 */
export function OptionChipGroup<T extends string>({
  title,
  options,
  isSelected,
  onSelect,
  role,
  colors,
  compact = false,
  headerAction,
  error = null,
}: OptionChipGroupProps<T>) {
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
        }}
      >
        <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
          {title}
        </Text>
        {headerAction && (
          <Pressable
            accessibilityRole="button"
            onPress={headerAction.onPress}
            hitSlop={8}
          >
            <Text style={{ fontSize: 13, fontWeight: "600", color: colors.primary }}>
              {headerAction.label}
            </Text>
          </Pressable>
        )}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((option) => {
          const selected = isSelected(option.value);
          return (
            <Pressable
              key={option.value}
              accessibilityRole={role}
              accessibilityState={
                role === "radio" ? { selected } : { checked: selected }
              }
              onPress={() => onSelect(option.value)}
              style={{
                paddingHorizontal: compact ? 12 : 14,
                paddingVertical: compact ? 8 : 9,
                borderRadius: 10,
                borderCurve: "continuous",
                borderWidth: 1,
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: selected
                  ? colors.primarySubtle
                  : colors.secondarySurface,
              }}
            >
              <Text
                style={{
                  fontSize: compact ? 13 : 14,
                  fontWeight: "600",
                  color: selected ? colors.primary : colors.text,
                }}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error && (
        <Text selectable style={{ fontSize: 13, color: colors.error, fontWeight: "500" }}>
          {error}
        </Text>
      )}
    </View>
  );
}
