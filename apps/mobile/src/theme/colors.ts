import type { ColorSchemeName } from "react-native";

export interface ThemeColors {
  readonly background: string;
  readonly card: string;
  readonly secondarySurface: string;
  readonly border: string;
  readonly text: string;
  readonly secondaryText: string;
  readonly rubyText: string;
  readonly primary: string;
  readonly primaryText: string;
  readonly primarySubtle: string;
  readonly success: string;
  readonly successSubtle: string;
  readonly error: string;
  readonly errorSubtle: string;
}

const LIGHT_COLORS: ThemeColors = {
  background: "#F5F6FA",
  card: "#FFFFFF",
  secondarySurface: "#EEF1F7",
  border: "#D5DCE6",
  text: "#111827",
  secondaryText: "#4B5563",
  rubyText: "#4B5563",
  primary: "#1D4ED8",
  primaryText: "#FFFFFF",
  primarySubtle: "#DBEAFE",
  success: "#15803D",
  successSubtle: "#DCFCE7",
  error: "#B91C1C",
  errorSubtle: "#FEE2E2",
};

const DARK_COLORS: ThemeColors = {
  background: "#0D1117",
  card: "#161B22",
  secondarySurface: "#21262D",
  border: "#30363D",
  text: "#F0F6FC",
  secondaryText: "#9CA3AF",
  rubyText: "#9CA3AF",
  primary: "#60A5FA",
  primaryText: "#0D1117",
  primarySubtle: "#172554",
  success: "#4ADE80",
  successSubtle: "#052E16",
  error: "#F87171",
  errorSubtle: "#450A0A",
};

export function getThemeColors(scheme: ColorSchemeName): ThemeColors {
  return scheme === "dark" ? DARK_COLORS : LIGHT_COLORS;
}
