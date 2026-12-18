import { Pressable, Text, TextInput, View } from "react-native";
import type { ThemeColors } from "../theme/colors";

/**
 * Props for `CountStepper`.
 */
interface CountStepperProps {
  /** Field heading displayed above the stepper controls. */
  readonly label: string;
  /** Controlled text value shown in the numeric input. */
  readonly value: string;
  /** Called when the user edits the numeric input directly. */
  readonly onChangeText: (value: string) => void;
  /** Called with `-1` or `+1` when the decrement or increment button is pressed. */
  readonly onStep: (delta: number) => void;
  /** Active theme color palette. */
  readonly colors: ThemeColors;
  /** Optional inline validation error displayed below the stepper controls. */
  readonly error?: string | null;
  /** Called when the numeric input loses focus. */
  readonly onBlur?: () => void;
}

/**
 * Numeric stepper combining decrement/increment buttons with direct text input
 * for selecting a quiz question count.
 *
 * @param props - Stepper label, controlled value, change callbacks, and theme colors.
 * @returns Labeled stepper control element.
 */
export function CountStepper({
  label,
  value,
  onChangeText,
  onStep,
  colors,
  error = null,
  onBlur,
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
          onBlur={onBlur}
          style={{
            minWidth: 72,
            height: 44,
            borderRadius: 10,
            borderCurve: "continuous",
            borderWidth: 1,
            borderColor: error ? colors.error : colors.border,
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
      {error && (
        <Text selectable style={{ fontSize: 13, color: colors.error, fontWeight: "500" }}>
          {error}
        </Text>
      )}
    </View>
  );
}
