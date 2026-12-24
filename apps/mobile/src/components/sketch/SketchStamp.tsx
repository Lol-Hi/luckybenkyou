import {
  CORRECT_STAMP_IDLE_ASSET,
  CORRECT_STAMP_SELECTED_ASSET,
  WRONG_STAMP_IDLE_ASSET,
  WRONG_STAMP_SELECTED_ASSET,
} from "@luckybenkyou/sketch-kit";
import { Pressable, View } from "react-native";
import { SketchVector } from "./SketchVector";

/** Props for `SketchStamp`. */
interface SketchStampProps {
  /** Whether the stamped question was answered correctly (`正解!`) or wrong (`ミス`). */
  readonly correct: boolean;
  /** Whether this stamp is currently selected for inline review. */
  readonly selected?: boolean;
  /** Rendered diameter in dp (defaults to `52`). */
  readonly size?: number;
  /** Optional press handler; when provided, renders as an accessible button. */
  readonly onPress?: () => void;
  /** Accessible label describing the stamp and question number. */
  readonly accessibilityLabel?: string;
}

/**
 * Circular Excalidraw answer stamp (`正解!` or `ミス`) rendered via `SketchVector`.
 * Supports both static review display and pressable summary grid selection.
 *
 * @param props - Correctness flag, selection state, size, press handler, and label.
 * @returns Pressable or static stamp element.
 */
export function SketchStamp({
  correct,
  selected = false,
  size = 52,
  onPress,
  accessibilityLabel,
}: SketchStampProps) {
  const asset = correct
    ? selected
      ? CORRECT_STAMP_SELECTED_ASSET
      : CORRECT_STAMP_IDLE_ASSET
    : selected
      ? WRONG_STAMP_SELECTED_ASSET
      : WRONG_STAMP_IDLE_ASSET;

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          accessibilityLabel ?? (correct ? "Correct answer stamp" : "Missed answer stamp")
        }
        accessibilityState={{ selected }}
        onPress={onPress}
        hitSlop={4}
      >
        <SketchVector asset={asset} width={size} height={size} />
      </Pressable>
    );
  }

  return (
    <View accessible={Boolean(accessibilityLabel)} accessibilityLabel={accessibilityLabel}>
      <SketchVector asset={asset} width={size} height={size} />
    </View>
  );
}
