import { useCallback, useEffect, useState } from "react";
import { BackHandler, Pressable, StyleSheet, Text } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";

import { AnimatedLogo, LOGO_ASSEMBLE_MS } from "@/components/animated-logo";
import { EASE_OUT_CSS } from "@/lib/motion";
import { colors, type } from "@/theme/colors";

const LOGO_SIZE = 168;
const FULL = { assembled: LOGO_ASSEMBLE_MS, hold: LOGO_ASSEMBLE_MS + 700, exit: 280, greet: 720 };
const REDUCED = { assembled: 0, hold: 1200, exit: 200, greet: 0 };
/** If the logo layers have not rendered by then, the intro carries on rather than holding the user. */
const LOAD_TIMEOUT_MS = 1500;

/** Waits until the UI thread is drawing frames, so a busy first frame cannot swallow the start of the build-up. */
const afterNextUiFrames = (callback: () => void) =>
  scheduleOnUI(() => {
    "worklet";
    requestAnimationFrame(() => requestAnimationFrame(() => scheduleOnRN(callback)));
  });

export function LogoIntro({ onAssembled, onDone }: { onAssembled: () => Promise<void>; onDone: () => void }) {
  const reduced = useReducedMotion();
  const timing = reduced ? REDUCED : FULL;
  const [started, setStarted] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const leave = useCallback(() => {
    onAssembled().then(() => setLeaving(true));
  }, [onAssembled]);

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      leave();
      return true;
    });
    return () => back.remove();
  }, [leave]);

  useEffect(() => {
    const timer = setTimeout(() => setStarted(true), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!started) return;
    const assembled = setTimeout(onAssembled, timing.assembled);
    const hold = setTimeout(leave, timing.hold);
    return () => {
      clearTimeout(assembled);
      clearTimeout(hold);
    };
  }, [started, onAssembled, leave, timing.assembled, timing.hold]);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(onDone, timing.exit);
    return () => clearTimeout(timer);
  }, [leaving, onDone, timing.exit]);

  return (
    <Animated.View
      accessibilityViewIsModal
      pointerEvents={leaving ? "none" : "auto"}
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: colors.background,
          opacity: leaving ? 0 : 1,
          transitionProperty: "opacity",
          transitionDuration: timing.exit,
          transitionTimingFunction: EASE_OUT_CSS,
        },
      ]}>
      <Pressable
        testID="logo-intro"
        accessibilityRole="button"
        accessibilityLabel="Selamat datang di LongevityHub"
        accessibilityHint="Ketuk untuk melanjutkan"
        onPress={leave}
        style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 24 }}>
        <AnimatedLogo
          size={LOGO_SIZE}
          phase={reduced ? "still" : started ? "assemble" : "hidden"}
          onShown={() => afterNextUiFrames(() => setStarted(true))}
        />
        <Animated.View
          style={[
            { opacity: 0 },
            started && {
              animationName: {
                from: { opacity: 0, transform: [{ translateY: reduced ? 0 : 8 }] },
                to: { opacity: 1, transform: [{ translateY: 0 }] },
              },
              animationDuration: 320,
              animationDelay: timing.greet,
              animationTimingFunction: EASE_OUT_CSS,
              animationFillMode: "both",
            },
          ]}>
          <Text style={[type.headline, { textAlign: "center" }]}>Selamat datang di LongevityHub</Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}
