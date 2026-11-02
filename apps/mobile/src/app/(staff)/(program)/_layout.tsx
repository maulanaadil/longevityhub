import { Stack } from "expo-router";

import { colors } from "@/theme/colors";

export const unstable_settings = { initialRouteName: "programs" };

export default function ProgramStack() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="programs" />
      <Stack.Screen name="program/[programId]" />
      <Stack.Screen name="program-builder/[programId]" />
      <Stack.Screen
        name="implementation/[programId]"
        options={{ presentation: "formSheet", sheetGrabberVisible: true, sheetAllowedDetents: [0.85, 1] }}
      />
    </Stack>
  );
}
