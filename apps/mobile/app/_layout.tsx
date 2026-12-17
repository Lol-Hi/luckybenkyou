import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QuizProvider } from "../src/lib/quizStore";
import { SettingsProvider } from "../src/lib/settingsContext";
import { getThemeColors } from "../src/theme/colors";

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
          },
        },
      }),
  );
  const colorScheme = useColorScheme();
  const colors = getThemeColors(colorScheme);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <SettingsProvider>
          <QuizProvider>
            <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: colors.card },
                headerTintColor: colors.text,
                contentStyle: { backgroundColor: colors.background },
                headerShadowVisible: false,
              }}
            >
              <Stack.Screen name="index" options={{ title: "Setup" }} />
              <Stack.Screen name="quiz" options={{ title: "Quiz" }} />
              <Stack.Screen name="summary" options={{ title: "Summary" }} />
              <Stack.Screen name="settings" options={{ title: "Settings" }} />
            </Stack>
          </QuizProvider>
        </SettingsProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
