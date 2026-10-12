import { Stack } from "expo-router";

export const unstable_settings = { initialRouteName: "home" };

export default function MemberHomeStack() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: "minimal", headerShadowVisible: false }}>
      <Stack.Screen name="home" options={{ title: "Pendaftaran", headerLargeTitleEnabled: true }} />
      <Stack.Screen name="section/[section]" options={{ title: "" }} />
      <Stack.Screen name="emergency-contacts" options={{ title: "Kontak darurat" }} />
      <Stack.Screen name="document" options={{ title: "Dokumen identitas" }} />
      <Stack.Screen name="consents" options={{ title: "Persetujuan" }} />
    </Stack>
  );
}
