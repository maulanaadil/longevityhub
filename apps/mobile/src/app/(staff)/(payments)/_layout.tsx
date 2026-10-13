import { Stack } from "expo-router";

import { colors } from "@/theme/colors";

export const unstable_settings = { initialRouteName: "payments" };

export default function PaymentsStack() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="payments" />
      <Stack.Screen name="invoice/[invoiceId]" />
      <Stack.Screen
        name="reject-proof/[invoiceId]"
        options={{ presentation: "formSheet", sheetGrabberVisible: true, sheetAllowedDetents: [0.6, 1] }}
      />
    </Stack>
  );
}
