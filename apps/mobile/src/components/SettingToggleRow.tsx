import { Switch, Text, View } from "react-native";
import type { ThemeColors } from "../theme/colors";

interface SettingToggleRowProps {
  readonly title: string;
  readonly description: string;
  readonly value: boolean;
  readonly onValueChange: (value: boolean) => void;
  readonly colors: ThemeColors;
}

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
