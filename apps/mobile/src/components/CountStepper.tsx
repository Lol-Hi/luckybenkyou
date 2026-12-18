import { Pressable, Text, TextInput, View } from "react-native";
import type { ThemeColors } from "../theme/colors";

interface CountStepperProps {
  readonly label: string;
  readonly value: string;
  readonly onChangeText: (value: string) => void;
  readonly onStep: (delta: number) => void;
  readonly colors: ThemeColors;
}

export function CountStepper({
  label,
  value,
  onChangeText,
  onStep,
  colors,
}: CountStepperProps) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text }}>
        {label}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Decrease question count"
          onPress={() => onStep(-1)}
          style={{
            width: 44,
            height: 44,
            borderRadius: 10,
            borderCurve: "continuous",
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.secondarySurface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ fontSize: 20, fontWeight: "600", color: colors.text }}>
            −
          </Text>
        </Pressable>

        <TextInput
          accessibilityLabel="Number of questions"
          keyboardType="number-pad"
          value={value}
          onChangeText={onChangeText}
          style={{
            minWidth: 72,
            height: 44,
            borderRadius: 10,
            borderCurve: "continuous",
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.secondarySurface,
            color: colors.text,
            textAlign: "center",
            fontSize: 16,
            fontWeight: "600",
            fontVariant: ["tabular-nums"],
            paddingHorizontal: 12,
          }}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Increase question count"
          onPress={() => onStep(1)}
          style={{
            width: 44,
            height: 44,
            borderRadius: 10,
            borderCurve: "continuous",
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.secondarySurface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ fontSize: 20, fontWeight: "600", color: colors.text }}>
            +
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
