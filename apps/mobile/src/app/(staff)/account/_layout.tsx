import { Stack } from "expo-router";

import { colors } from "@/theme/colors";

export default function AccountStack() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="index" />
    </Stack>
  );
}
