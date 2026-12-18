import { Switch, Text, View } from "react-native";
import type { ThemeColors } from "../theme/colors";

/**
 * Props for `SettingToggleRow`.
 */
interface SettingToggleRowProps {
  /** Primary setting label, also used as the switch accessibility label. */
  readonly title: string;
  /** Supporting explanation displayed below the title. */
  readonly description: string;
  /** Current boolean toggle state. */
  readonly value: boolean;
  /** Called with the next boolean value when the switch is toggled. */
  readonly onValueChange: (value: boolean) => void;
  /** Active theme color palette. */
  readonly colors: ThemeColors;
}

/**
 * Horizontal settings row pairing a title and description with a native `Switch`.
 *
 * @param props - Row copy, controlled boolean value, change handler, and theme colors.
 * @returns Toggle row element.
 */
export function SettingToggleRow({
  title,
  description,
  value,
  onValueChange,
  colors,
}: SettingToggleRowProps) {
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 12,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
          {title}
        </Text>
        <Text style={{ fontSize: 13, color: colors.secondaryText }}>
          {description}
        </Text>
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={onValueChange}
      />
    </View>
  );
}
