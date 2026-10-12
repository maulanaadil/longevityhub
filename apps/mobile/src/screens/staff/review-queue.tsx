import { router } from "expo-router";
import { FlatList, RefreshControl, Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { useQueue, type QueueItem } from "@/hooks/use-review";
import { formatDateTime } from "@/lib/format";
import { brand, colors } from "@/theme/colors";

export function ReviewQueue() {
  const queue = useQueue();

  if (!queue.data) {
    if (queue.error) return <ErrorState error={queue.error} onRetry={() => queue.refetch()} />;
    return <LoadingState />;
  }

  return (
    <FlatList
      testID="review-queue"
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 140 }}
      data={queue.data}
      keyExtractor={(i) => i.profileId}
      refreshControl={<RefreshControl refreshing={queue.isRefetching} onRefresh={() => queue.refetch()} />}
      ListEmptyComponent={
        <EmptyState title="Tidak ada antrean" message="Pendaftaran baru yang diajukan member akan muncul di sini." />
      }
      renderItem={({ item }) => <QueueRow item={item} />}
    />
  );
}

function QueueRow({ item }: { item: QueueItem }) {
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={() => router.push({ pathname: "/[profileId]", params: { profileId: item.profileId } })}
      style={{
        backgroundColor: colors.card,
        borderRadius: 16,
        borderCurve: "continuous",
        padding: 16,
        gap: 6,
        boxShadow: "0 1px 2px rgba(0, 0, 0, 0.04)",
      }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
        <Text style={{ color: colors.label, fontSize: 17, fontWeight: "600", flex: 1 }} numberOfLines={1}>
          {item.fullName ?? "Tanpa nama"}
        </Text>
        {item.round > 1 && <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>Putaran {item.round}</Text>}
      </View>
      <Text style={{ color: colors.secondaryLabel, fontSize: 14 }}>Diajukan {formatDateTime(item.submittedAt)}</Text>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <Tag
          tone={item.overdue ? brand.danger : colors.secondaryLabel}
          label={item.overdue ? "Lewat tenggat" : `Tenggat ${formatDateTime(item.reviewDueAt)}`}
        />
        {item.openDuplicates > 0 && <Tag tone={brand.warning} label={`${item.openDuplicates} calon duplikat`} />}
        {item.reviewerId && <Tag tone={brand.accent} label="Sedang ditinjau" />}
      </View>
    </PressableScale>
  );
}

function Tag({ label, tone }: { label: string; tone: unknown }) {
  return (
    <Text style={{ color: tone as string, fontSize: 13, fontWeight: "600" }}>
      {label}
    </Text>
  );
}
