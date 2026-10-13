import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { Appearance } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";

import { queryClient } from "@/lib/query";
import { useRole, useSession } from "@/lib/session";
import { colors } from "@/theme/colors";

SplashScreen.preventAutoHideAsync();
Appearance.setColorScheme("light");

export default function RootLayout() {
  const hydrated = useSession((s) => s.hydrated);
  const { signedIn, isMember, isStaff, mfaPending } = useRole();
  const reduced = useReducedMotion();

  useEffect(() => {
    useSession.getState().hydrate();
  }, []);

  useEffect(() => {
    if (hydrated) SplashScreen.hideAsync();
  }, [hydrated]);

  useEffect(() => {
    if (!signedIn) queryClient.clear();
  }, [signedIn]);

  if (!hydrated) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: reduced ? "fade" : "default",
            contentStyle: { backgroundColor: colors.background },
          }}>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={mfaPending}>
            <Stack.Screen name="mfa" />
          </Stack.Protected>
          <Stack.Protected guard={isMember}>
            <Stack.Screen name="(member)" />
          </Stack.Protected>
          <Stack.Protected guard={isStaff}>
            <Stack.Screen name="(staff)" />
          </Stack.Protected>
        </Stack>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
