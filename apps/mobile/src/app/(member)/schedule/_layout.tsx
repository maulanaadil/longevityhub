import { Stack } from "expo-router";

import { colors } from "@/theme/colors";

export const unstable_settings = { initialRouteName: "index" };

export default function ScheduleStack() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="index" />
    </Stack>
  );
}
