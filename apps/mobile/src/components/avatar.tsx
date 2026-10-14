import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { brand, type } from "@/theme/colors";

const initials = (name: string | null | undefined) =>
  (name ?? "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

export function Avatar({ name, size = 44 }: { name: string | null | undefined; size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: brand.primaryTint,
        alignItems: "center",
        justifyContent: "center",
      }}>
      <Text style={{ color: brand.primary, fontSize: size * 0.38, fontWeight: "600" }}>{initials(name) || "?"}</Text>
    </View>
  );
}

export function ProfileHeader({ name, subtitle, badge }: { name: string; subtitle?: string | null; badge?: ReactNode }) {
  return (
    <View style={{ alignItems: "center", gap: 12, paddingTop: 8 }}>
      <Avatar name={name} size={84} />
      <View style={{ alignItems: "center", gap: 4 }}>
        <Text testID="profile-header-name" accessibilityRole="header" style={[type.headline, { textAlign: "center" }]}>
          {name}
        </Text>
        {subtitle ? <Text style={[type.subhead, { textAlign: "center", fontVariant: ["tabular-nums"] }]}>{subtitle}</Text> : null}
      </View>
      {badge}
    </View>
  );
}
