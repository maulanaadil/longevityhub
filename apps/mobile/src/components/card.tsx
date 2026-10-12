import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { colors } from "@/theme/colors";

export function Card({ title, children, footer }: { title?: string; children: ReactNode; footer?: string }) {
  return (
    <View style={{ gap: 8 }}>
      {title && (
        <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontWeight: "600", paddingHorizontal: 4 }}>{title}</Text>
      )}
      <View
        style={{
          backgroundColor: colors.card,
          borderRadius: 16,
          borderCurve: "continuous",
          padding: 16,
          gap: 14,
          boxShadow: "0 1px 2px rgba(0, 0, 0, 0.04)",
        }}>
        {children}
      </View>
      {footer && <Text style={{ color: colors.tertiaryLabel, fontSize: 13, paddingHorizontal: 4 }}>{footer}</Text>}
    </View>
  );
}

export function Row({ label, value, testID }: { label: string; value: string | null | undefined; testID?: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>{label}</Text>
      <Text testID={testID} selectable style={{ color: colors.label, fontSize: 15, flexShrink: 1, textAlign: "right" }}>
        {value || "–"}
      </Text>
    </View>
  );
}
