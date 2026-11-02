import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { useNotifications } from "@/hooks/notifications/use-notifications";
import { brand, colors } from "@/theme/colors";

export function NotificationBell({ onBrand = false }: { onBrand?: boolean }) {
  const unread = useNotifications().data?.unreadCount ?? 0;
  return (
    <PressableScale
      testID="notifications-open"
      accessibilityRole="button"
      accessibilityLabel={unread ? `Pemberitahuan, ${unread} belum dibaca` : "Pemberitahuan"}
      onPress={() => router.push("/notifications")}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: onBrand ? "rgba(255,255,255,0.16)" : colors.fill,
      }}>
      <SymbolView
        name={{ ios: unread ? "bell.badge" : "bell", android: "notifications", web: "notifications" }}
        tintColor={onBrand ? brand.onPrimary : colors.label}
        size={20}
      />
      {unread > 0 && (
        <View
          style={{
            position: "absolute",
            top: 4,
            right: 2,
            minWidth: 18,
            height: 18,
            borderRadius: 9,
            paddingHorizontal: 4,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: brand.danger,
          }}>
          <Text style={{ color: brand.onPrimary, fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
            {unread > 9 ? "9+" : unread}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}
