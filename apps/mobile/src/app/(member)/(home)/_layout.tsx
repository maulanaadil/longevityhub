import { Stack } from "expo-router";

import { colors } from "@/theme/colors";

export const unstable_settings = { initialRouteName: "home" };

export default function MemberHomeStack() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="home" />
    </Stack>
  );
}
