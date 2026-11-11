import type { NotificationView } from "@repo/contracts";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { FlatList, Pressable, Text, View } from "react-native";

import { Title, TopBar } from "@/components/header";
import { Refresh, useScreenPadding } from "@/components/screen";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { useMarkNotificationsRead, useNotifications } from "@/hooks/notifications/use-notifications";
import { formatRelativeDay, formatTime } from "@/lib/format";
import { targetHref, useAudience } from "@/lib/push";
import { brand, colors } from "@/theme/colors";

export function NotificationsScreen() {
  const inbox = useNotifications();
  const markRead = useMarkNotificationsRead();
  const audience = useAudience();
  const padding = useScreenPadding(true);
  const unread = useRef(0);
  const unreadCount = inbox.data?.unreadCount ?? 0;
  const { mutate } = markRead;

  useEffect(() => {
    unread.current = unreadCount;
  }, [unreadCount]);

  useEffect(
    () => () => {
      if (unread.current > 0) mutate(undefined);
    },
    [mutate],
  );

  if (inbox.isPending) return <LoadingState />;
  if (inbox.isError) return <ErrorState error={inbox.error} onRetry={() => inbox.refetch()} />;

  const open = (n: NotificationView) => {
    const href = targetHref(n.target, audience);
    if (href) router.push(href);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <FlatList
        testID="notifications"
        data={inbox.data.items}
        keyExtractor={(n) => n.notificationId}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={padding}
        refreshControl={<Refresh refreshing={inbox.isRefetching} onRefresh={() => inbox.refetch()} />}
        ListHeaderComponent={<Title>Pemberitahuan</Title>}
        ListEmptyComponent={
          <EmptyState
            testID="notifications-empty"
            icon={{ ios: "bell", android: "notifications", web: "notifications" }}
            title="Belum ada pemberitahuan"
            message="Kabar tentang program, jadwal, dan sesi komunitas Anda muncul di sini."
          />
        }
        renderItem={({ item }) => <NotificationRow item={item} onPress={() => open(item)} />}
      />
    </View>
  );
}

function NotificationRow({ item, onPress }: { item: NotificationView; onPress: () => void }) {
  const fresh = !item.readAt;
  return (
    <Pressable
      testID={`notification-${item.type}`}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${item.body}`}
      onPress={onPress}
      disabled={!item.target}
      style={({ pressed }) => ({
        flexDirection: "row",
        gap: 12,
        padding: 16,
        borderRadius: 20,
        borderCurve: "continuous",
        backgroundColor: pressed ? colors.fill : fresh ? brand.primaryTint : colors.surface,
      })}>
      <View
        style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, backgroundColor: fresh ? brand.primary : "transparent" }}
      />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
          <Text style={{ flex: 1, color: colors.label, fontSize: 16, fontWeight: "600" }}>{item.title}</Text>
          <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>
            {`${formatRelativeDay(item.createdAt)} ${formatTime(item.createdAt)}`}
          </Text>
        </View>
        <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>{item.body}</Text>
      </View>
    </Pressable>
  );
}
