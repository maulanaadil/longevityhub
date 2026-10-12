import { Stack } from "expo-router";

export const unstable_settings = { initialRouteName: "queue" };

const SHEET = {
  presentation: "formSheet" as const,
  sheetGrabberVisible: true,
  sheetAllowedDetents: [0.6, 1],
};

export default function QueueStack() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: "minimal", headerShadowVisible: false }}>
      <Stack.Screen name="queue" options={{ title: "Antrean tinjauan", headerLargeTitleEnabled: true }} />
      <Stack.Screen name="[profileId]" options={{ title: "Tinjau pendaftaran" }} />
      <Stack.Screen name="fixes/[profileId]" options={{ ...SHEET, title: "Minta perbaikan" }} />
      <Stack.Screen name="reject/[profileId]" options={{ ...SHEET, title: "Tolak pendaftaran" }} />
      <Stack.Screen name="duplicate/[id]" options={{ ...SHEET, title: "Calon duplikat" }} />
    </Stack>
  );
}
