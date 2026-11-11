import { SymbolView } from "expo-symbols";
import { ActivityIndicator, Text, View, type DimensionValue } from "react-native";
import { EaseView } from "react-native-ease";
import Animated, { useReducedMotion } from "react-native-reanimated";

import { Button } from "@/components/button";
import type { Symbol } from "@/components/list";
import { ApiError } from "@/config/http";
import { NOTICE_ENTER, SPINNER_ENTER } from "@/lib/motion";
import { brand, colors } from "@/theme/colors";

export function LoadingState() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: colors.background }}>
      <Animated.View entering={SPINNER_ENTER}>
        <ActivityIndicator color={brand.primary} accessibilityLabel="Memuat" />
      </Animated.View>
    </View>
  );
}

const PULSE = { type: "timing", duration: 900, easing: "easeInOut", loop: "reverse" } as const;

/** The pulse runs natively (Core Animation, Android Animator), so it keeps breathing while JS is busy loading. */
export function Skeleton({
  width = "100%",
  height,
  radius = 8,
  tint = colors.fill,
}: {
  width?: DimensionValue;
  height: number;
  radius?: number;
  tint?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <EaseView
      initialAnimate={{ opacity: 1 }}
      animate={{ opacity: reduced ? 1 : 0.5 }}
      transition={reduced ? { type: "none" } : PULSE}
      style={{ width, height, borderRadius: radius, borderCurve: "continuous", backgroundColor: tint }}
    />
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        padding: 24,
        gap: 20,
        backgroundColor: colors.background,
      }}>
      <Text selectable style={{ color: colors.label, fontSize: 17, lineHeight: 24, textAlign: "center" }}>
        {error instanceof Error ? error.message : "Terjadi kesalahan"}
      </Text>
      <Button label="Coba lagi" variant="secondary" onPress={onRetry} />
    </View>
  );
}

export function EmptyState({ title, message, icon, testID }: { title: string; message: string; icon?: Symbol; testID?: string }) {
  return (
    <View
      testID={testID}
      style={{
        padding: 24,
        gap: 8,
        borderRadius: 20,
        borderCurve: "continuous",
        backgroundColor: colors.fill,
      }}>
      {icon && <SymbolView name={icon} tintColor={colors.secondaryLabel} size={28} style={{ marginBottom: 4 }} />}
      <Text style={{ color: colors.label, fontSize: 17, fontWeight: "600" }}>{title}</Text>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>{message}</Text>
    </View>
  );
}

export function InlineError({ error }: { error: unknown }) {
  if (!error) return null;
  const apiError = error instanceof ApiError ? error : undefined;
  const lines = [
    error instanceof Error ? error.message : "Terjadi kesalahan",
    ...(apiError?.fieldErrors.map((e) => `• ${e.message}`) ?? []),
  ];
  return (
    <Animated.View
      testID="inline-error"
      entering={NOTICE_ENTER}
      style={{ backgroundColor: brand.dangerTint, borderRadius: 16, borderCurve: "continuous", padding: 16, gap: 4 }}>
      {lines.map((l, i) => (
        <Text key={i} selectable style={{ color: brand.danger, fontSize: 15, fontWeight: i === 0 ? "600" : "400" }}>
          {l}
        </Text>
      ))}
    </Animated.View>
  );
}
