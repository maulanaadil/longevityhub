import { ActivityIndicator, Text, View } from "react-native";

import { Button } from "@/components/button";
import { ApiError } from "@/lib/api";
import { brand, colors } from "@/theme/colors";

export function LoadingState() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32 }}>
      <ActivityIndicator />
    </View>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 16 }}>
      <Text selectable style={{ color: colors.label, fontSize: 17, textAlign: "center" }}>
        {error instanceof Error ? error.message : "Terjadi kesalahan"}
      </Text>
      <Button label="Coba lagi" variant="secondary" onPress={onRetry} />
    </View>
  );
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <View style={{ alignItems: "center", padding: 32, gap: 8 }}>
      <Text style={{ color: colors.label, fontSize: 17, fontWeight: "600" }}>{title}</Text>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, textAlign: "center" }}>{message}</Text>
    </View>
  );
}

/** Inline error for a failed save; the form keeps its draft so the user can retry. */
export function InlineError({ error }: { error: unknown }) {
  if (!error) return null;
  const apiError = error instanceof ApiError ? error : undefined;
  const lines = [
    error instanceof Error ? error.message : "Terjadi kesalahan",
    ...(apiError?.fieldErrors.map((e) => `• ${e.message}`) ?? []),
    ...(apiError?.gaps.map((g) => `• ${g.description}`) ?? []),
  ];
  return (
    <View
      testID="inline-error"
      style={{ backgroundColor: "rgba(192, 54, 44, 0.08)", borderRadius: 12, borderCurve: "continuous", padding: 12, gap: 4 }}>
      {lines.map((l, i) => (
        <Text key={i} selectable style={{ color: brand.danger, fontSize: 14, fontWeight: i === 0 ? "600" : "400" }}>
          {l}
        </Text>
      ))}
    </View>
  );
}
