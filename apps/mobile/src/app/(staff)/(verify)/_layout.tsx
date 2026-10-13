import { Stack } from "expo-router";

import { colors } from "@/theme/colors";

export const unstable_settings = { initialRouteName: "verifications" };

export default function VerifyStack() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="verifications" />
      <Stack.Screen name="registration/[profileId]" />
      <Stack.Screen name="member-schedule/[scheduleId]" />
      <Stack.Screen name="member-new-schedule" />
      <Stack.Screen
        name="reject/[profileId]"
        options={{ presentation: "formSheet", sheetGrabberVisible: true, sheetAllowedDetents: [0.6, 1] }}
      />
      <Stack.Screen
        name="coach/[profileId]"
        options={{ presentation: "formSheet", sheetGrabberVisible: true, sheetAllowedDetents: [0.6, 1] }}
      />
    </Stack>
  );
}
