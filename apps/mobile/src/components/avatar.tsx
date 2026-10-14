import { Text, View } from "react-native";

import { brand } from "@/theme/colors";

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

export function HeaderProfile({ name, caption }: { name: string; caption?: string | null }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      <View style={{ borderRadius: 36, borderWidth: 3, borderColor: "rgba(255,255,255,0.85)" }}>
        <Avatar name={name} size={64} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          testID="profile-header-name"
          accessibilityRole="header"
          numberOfLines={2}
          style={{ color: brand.onPrimary, fontSize: 22, fontWeight: "700", letterSpacing: -0.4 }}>
          {name}
        </Text>
        {caption ? (
          <Text selectable numberOfLines={1} style={{ color: "rgba(255,255,255,0.78)", fontSize: 15 }}>
            {caption}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
