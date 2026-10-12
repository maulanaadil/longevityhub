import { Stack } from "expo-router";

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: "minimal", headerShadowVisible: false }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="sign-up" options={{ title: "Daftar sebagai Member" }} />
      <Stack.Screen name="sign-in" options={{ title: "Masuk" }} />
    </Stack>
  );
}
