import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { Appearance } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { useReducedMotion } from "react-native-reanimated";

import { LogoIntro } from "@/components/logo-intro";
import { useIntro } from "@/lib/intro";
import { startPush, useAudience } from "@/lib/push";
import { queryClient } from "@/lib/query";
import { useRole, useSession } from "@/lib/session";
import { colors } from "@/theme/colors";

SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 250, fade: true });
Appearance.setColorScheme("light");

export default function RootLayout() {
  const hydrated = useSession((s) => s.hydrated);
  const { signedIn, isMember, isStaff, mfaPending, user } = useRole();
  const introFor = useIntro((s) => s.userId);
  const introHolding = useIntro((s) => !!s.enter);
  const { commit: commitIntro, finish: finishIntro } = useIntro.getState();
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

  const audience = useAudience();
  const pushReady = (isMember || isStaff) && !introFor;
  useEffect(() => {
    if (!pushReady) return;
    const stop = startPush(audience);
    return () => {
      stop.then((remove) => remove());
    };
  }, [pushReady, audience]);

  if (!hydrated) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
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
            <Stack.Protected guard={isMember || isStaff}>
              <Stack.Screen name="notifications" />
            </Stack.Protected>
          </Stack>
          {(introHolding || (introFor && introFor === user?.id && (isMember || isStaff))) && (
            <LogoIntro onAssembled={commitIntro} onDone={finishIntro} />
          )}
        </QueryClientProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
