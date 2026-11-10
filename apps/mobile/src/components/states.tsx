import { ActivityIndicator, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { Button } from "@/components/button";
import { ApiError } from "@/config/http";
import { NOTICE_ENTER } from "@/lib/motion";
import { brand, colors } from "@/theme/colors";

export function LoadingState() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: colors.background }}>
      <ActivityIndicator color={brand.primary} />
    </View>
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

export function EmptyState({ title, message, testID }: { title: string; message: string; testID?: string }) {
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
