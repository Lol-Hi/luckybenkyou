import { SKETCH_COLORS } from "@luckybenkyou/sketch-kit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QuizProvider } from "../src/lib/quizStore";
import { SettingsProvider } from "../src/lib/settingsContext";

/**
 * Root Expo Router layout loading `Excalifont`, configuring safe-area,
 * React Query, settings, and quiz session providers, and rendering the
 * ruled-notebook stack navigator (`index`, `quiz`, `summary`, and `settings`).
 *
 * @returns Root provider tree and stack navigator, or a paper-colored placeholder while fonts load.
 */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Excalifont: require("@luckybenkyou/sketch-kit/assets/fonts/Excalifont-Regular.ttf"),
  });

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

  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: SKETCH_COLORS.paperBg }} />;
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <SettingsProvider>
          <QuizProvider>
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: SKETCH_COLORS.paperBg },
              }}
            >
              <Stack.Screen name="index" />
              <Stack.Screen name="quiz" />
              <Stack.Screen name="summary" />
              <Stack.Screen
                name="settings"
                options={{
                  presentation: "transparentModal",
                  animation: "fade",
                }}
              />
            </Stack>
          </QuizProvider>
        </SettingsProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
