import { Pressable, Text, View } from "react-native";
import type { ThemeColors } from "../theme/colors";

interface OptionChipItem<T extends string> {
  readonly value: T;
  readonly label: string;
}

interface OptionChipGroupProps<T extends string> {
  readonly title: string;
  readonly options: readonly OptionChipItem<T>[];
  readonly isSelected: (value: T) => boolean;
  readonly onSelect: (value: T) => void;
  readonly role: "radio" | "checkbox";
  readonly colors: ThemeColors;
  readonly compact?: boolean;
}

export function OptionChipGroup<T extends string>({
  title,
  options,
  isSelected,
  onSelect,
  role,
  colors,
  compact = false,
}: OptionChipGroupProps<T>) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
        {title}
      </Text>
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
    </View>
  );
}
