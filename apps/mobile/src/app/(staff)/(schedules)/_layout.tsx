import { Stack } from "expo-router";

import { colors } from "@/theme/colors";

export const unstable_settings = { initialRouteName: "schedules" };

export default function SchedulesStack() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="schedules" />
      <Stack.Screen name="schedule/[scheduleId]" />
      <Stack.Screen name="new-schedule" />
      <Stack.Screen name="baseline/[profileId]" />
      <Stack.Screen name="community" />
      <Stack.Screen name="community-event/[eventId]" />
      <Stack.Screen name="new-community-event" />
      <Stack.Screen
        name="community-assign/[eventId]"
        options={{ presentation: "formSheet", sheetGrabberVisible: true, sheetAllowedDetents: [0.75, 1] }}
      />
      <Stack.Screen
        name="baseline-domain/[profileId]/[domain]"
        options={{ presentation: "formSheet", sheetGrabberVisible: true, sheetAllowedDetents: [0.75, 1] }}
      />
    </Stack>
  );
}
