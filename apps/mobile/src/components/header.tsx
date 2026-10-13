import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PressableScale } from "@/components/pressable-scale";
import { brand, colors, type } from "@/theme/colors";

const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);

export function BackButton({ onPress, testID = "back-button" }: { onPress?: () => void; testID?: string }) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel="Kembali"
      onPress={onPress ?? (() => router.back())}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: colors.fill,
        alignItems: "center",
        justifyContent: "center",
      }}>
      <SymbolView
        name={{ ios: "arrow.left", android: "arrow_back", web: "arrow_back" }}
        tintColor={colors.label}
        size={18}
        weight="medium"
      />
    </PressableScale>
  );
}

export function ProgressTrack({ progress }: { progress: number }) {
  const reduced = useReducedMotion();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
      style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.track, overflow: "hidden" }}>
      <Animated.View
        style={{
          height: 4,
          borderRadius: 2,
          backgroundColor: brand.primary,
          transformOrigin: "left",
          transform: [{ scaleX: Math.max(0.04, Math.min(1, progress)) }],
          transitionProperty: "transform",
          transitionDuration: reduced ? 0 : 300,
          transitionTimingFunction: EASE_OUT,
        }}
      />
    </View>
  );
}

export function TopBar({ onBack, progress, right }: { onBack?: () => void; progress?: number; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        paddingTop: insets.top + 8,
        paddingHorizontal: 24,
        paddingBottom: 8,
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
        minHeight: insets.top + 60,
        backgroundColor: colors.background,
      }}>
      {onBack ? <BackButton onPress={onBack} /> : <View style={{ width: 44, height: 44 }} />}
      {progress !== undefined ? <ProgressTrack progress={progress} /> : <View style={{ flex: 1 }} />}
      {right}
    </View>
  );
}

export function Title({ children, subtitle, testID }: { children: string; subtitle?: string; testID?: string }) {
  return (
    <View style={{ gap: 8 }}>
      <Text testID={testID} accessibilityRole="header" style={type.title}>
        {children}
      </Text>
      {subtitle ? <Text style={{ color: colors.secondaryLabel, fontSize: 17, lineHeight: 24 }}>{subtitle}</Text> : null}
    </View>
  );
}
