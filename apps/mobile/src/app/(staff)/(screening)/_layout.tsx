import { Stack } from "expo-router";

import { colors } from "@/theme/colors";

export const unstable_settings = { initialRouteName: "screenings" };

export default function ScreeningStack() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="screenings" />
      <Stack.Screen name="screening/[screeningId]" />
    </Stack>
  );
}
