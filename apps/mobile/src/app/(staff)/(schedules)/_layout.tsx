import { Stack } from "expo-router";

import { colors } from "@/theme/colors";

export const unstable_settings = { initialRouteName: "schedules" };

export default function SchedulesStack() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="schedules" />
      <Stack.Screen name="schedule/[scheduleId]" />
      <Stack.Screen name="new-schedule" />
    </Stack>
  );
}
