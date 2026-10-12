import { Stack } from "expo-router";

export default function AccountStack() {
  return (
    <Stack screenOptions={{ headerShadowVisible: false }}>
      <Stack.Screen name="index" options={{ title: "Akun", headerLargeTitleEnabled: true }} />
    </Stack>
  );
}
