import type { ProgramQueueItem, ProgramStatus } from "@repo/contracts";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import type { Symbol } from "@/components/list";
import { Refresh } from "@/components/screen";
import { NotificationBell } from "@/components/notification-bell";
import { Segmented } from "@/components/segmented";
import { toneColors, type Tone } from "@/components/status-pill";
import { EmptyState, InlineError, LoadingState } from "@/components/states";
import { useProgramQueue } from "@/hooks/program/use-program";
import { formatRelativeDay } from "@/lib/format";
import { HEALTH_STATUS_LABEL, HEALTH_STATUS_TONE } from "@/lib/labels";
import { useRole } from "@/lib/session";
import { colors, type } from "@/theme/colors";

const GUTTER = 24;
const AVATAR = 44;

type Segment = { value: ProgramStatus; label: string; empty: { title: string; message: string } };

const DOCTOR_SEGMENTS: Segment[] = [
  {
    value: "MENUNGGU_PROGRAM",
    label: "Order baru",
    empty: {
      title: "Tidak ada order program",
      message: "Member muncul di sini setelah menyetujui ketentuan. Anda akan mendapat notifikasi saat ada order baru.",
    },
  },
  {
    value: "PERLU_REVISI",
    label: "Perlu revisi",
    empty: {
      title: "Tidak ada program yang perlu direvisi",
      message: "Program yang belum disetujui member muncul di sini bersama alasannya.",
    },
  },
  {
    value: "MENUNGGU_PERSETUJUAN",
    label: "Di member",
    empty: {
      title: "Tidak ada yang menunggu member",
      message: "Program yang sudah Anda kirim muncul di sini sampai member menyetujui atau meminta revisi.",
    },
  },
];

const ADMIN_SEGMENTS: Segment[] = [
  {
    value: "MENUNGGU_JADWAL",
    label: "Perlu jadwal",
    empty: {
      title: "Tidak ada program yang perlu dijadwalkan",
      message: "Member muncul di sini setelah memilih Health Coach. Atur tanggal mulai setelah membership-nya aktif.",
    },
  },
  {
    value: "PILIH_COACH",
    label: "Pilih coach",
    empty: {
      title: "Tidak ada yang sedang memilih coach",
      message: "Member yang sudah menyetujui program dan belum memilih Health Coach muncul di sini.",
    },
  },
  {
    value: "BERJALAN",
    label: "Berjalan",
    empty: {
      title: "Belum ada program berjalan",
      message: "Program yang sudah Anda jadwalkan muncul di sini selama 12 minggu.",
    },
  },
];

export function ProgramQueue() {
  const insets = useSafeAreaInsets();
  const { isDoctor, user } = useRole();
  const segments = isDoctor ? DOCTOR_SEGMENTS : ADMIN_SEGMENTS;
  const [status, setStatus] = useState<ProgramStatus>(segments[0]!.value);
  const [scrolled, setScrolled] = useState(false);
  const queue = useProgramQueue(status);
  const segment = segments.find((s) => s.value === status) ?? segments[0]!;
  const showHub = (user?.hubIds.length ?? 0) > 1;
  const items = queue.data ?? [];

  return (
    <View testID="program-queue" style={{ flex: 1, backgroundColor: colors.background }}>
      <View
        style={{
          paddingTop: insets.top + 12,
          paddingHorizontal: GUTTER,
          paddingBottom: 12,
          gap: 12,
          backgroundColor: colors.background,
          borderBottomWidth: 1,
          borderBottomColor: scrolled ? colors.separator : "transparent",
        }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
          <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.4} style={[type.title, { flex: 1 }]}>
            Program
          </Text>
          <NotificationBell />
        </View>
        <Segmented
          value={status}
          options={segments.map(({ value, label }) => ({ value, label }))}
          onChange={setStatus}
          testIDPrefix="program-filter"
        />
      </View>
      <FlatList
        testID="program-list"
        contentInsetAdjustmentBehavior="automatic"
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: 8, paddingBottom: 48 }}
        data={items}
        keyExtractor={(i) => i.programId}
        scrollEventThrottle={16}
        onScroll={(e) => {
          const next = e.nativeEvent.contentOffset.y > 2;
          if (next !== scrolled) setScrolled(next);
        }}
        refreshControl={
          <Refresh refreshing={queue.isRefetching && !queue.isFetchingNextPage} onRefresh={() => queue.refetch()} />
        }
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (queue.hasNextPage) queue.fetchNextPage();
        }}
        ItemSeparatorComponent={RowSeparator}
        ListEmptyComponent={
          queue.isLoading ? (
            <LoadingState />
          ) : queue.error ? (
            <InlineError error={queue.error} />
          ) : (
            <EmptyState {...segment.empty} testID="program-queue-empty" />
          )
        }
        renderItem={({ item, index }) => (
          <ProgramRow
            item={item}
            doctor={isDoctor}
            showHub={showHub}
            first={index === 0}
            last={index === items.length - 1}
          />
        )}
      />
    </View>
  );
}

function RowSeparator() {
  return (
    <View style={{ backgroundColor: colors.surface }}>
      <View style={{ height: 1, marginLeft: 14 + AVATAR + 12, backgroundColor: colors.hairline }} />
    </View>
  );
}

const ICON = {
  ordered: { ios: "tray.and.arrow.down", android: "move_to_inbox", web: "move_to_inbox" },
  updated: { ios: "clock", android: "schedule", web: "schedule" },
  coach: { ios: "person.fill", android: "person", web: "person" },
  paid: { ios: "checkmark.circle.fill", android: "check_circle", web: "check_circle" },
  unpaid: { ios: "hourglass", android: "hourglass_empty", web: "hourglass_empty" },
  health: { ios: "heart.fill", android: "favorite", web: "favorite" },
} satisfies Record<string, Symbol>;

const relative = (iso: string) => {
  const day = formatRelativeDay(iso);
  return /^\d/.test(day) ? day : day.toLowerCase();
};

const timing = (item: ProgramQueueItem) =>
  item.status === "MENUNGGU_PROGRAM" ? `Masuk ${relative(item.orderedAt)}` : `Diperbarui ${relative(item.updatedAt)}`;

type RowProps = { item: ProgramQueueItem; doctor: boolean; showHub: boolean; first: boolean; last: boolean };

function ProgramRow({ item, doctor, showHub, first, last }: RowProps) {
  const details = [item.memberNumber, showHub ? item.hubName : null].filter(Boolean).join(" · ");
  const waitingPayment = !doctor && item.status === "MENUNGGU_JADWAL" && !item.membershipActive;
  const radius = 20;

  return (
    <Pressable
      testID={`program-row-${item.programId}`}
      accessibilityRole="button"
      accessibilityLabel={[
        item.fullName,
        item.memberNumber,
        doctor && item.healthStatus ? HEALTH_STATUS_LABEL[item.healthStatus] : null,
        timing(item),
        item.rejectionReason ? `Alasan member: ${item.rejectionReason}` : null,
        !doctor && item.coach ? `Coach ${item.coach.name}` : null,
        waitingPayment ? "Menunggu pembayaran" : null,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={() => router.push({ pathname: "/program/[programId]", params: { programId: item.programId } })}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.fill : colors.surface,
        borderTopLeftRadius: first ? radius : 0,
        borderTopRightRadius: first ? radius : 0,
        borderBottomLeftRadius: last ? radius : 0,
        borderBottomRightRadius: last ? radius : 0,
        borderCurve: "continuous",
        paddingHorizontal: 14,
        paddingVertical: 14,
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 12,
      })}>
      <Avatar name={item.fullName} size={AVATAR} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text numberOfLines={1} style={{ color: colors.label, fontSize: 17, fontWeight: "600" }}>
          {item.fullName}
        </Text>
        {details ? (
          <Text numberOfLines={1} style={{ color: colors.secondaryLabel, fontSize: 15, fontVariant: ["tabular-nums"] }}>
            {details}
          </Text>
        ) : null}
        {item.rejectionReason ? (
          <Text numberOfLines={2} style={{ color: colors.label, fontSize: 15, lineHeight: 20, fontStyle: "italic" }}>
            {`“${item.rejectionReason}”`}
          </Text>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 4 }}>
          {doctor && item.healthStatus ? (
            <Meta tone={HEALTH_STATUS_TONE[item.healthStatus]} icon={ICON.health} label={HEALTH_STATUS_LABEL[item.healthStatus]} />
          ) : null}
          {!doctor && item.coach ? <Meta tone="neutral" icon={ICON.coach} label={item.coach.name} /> : null}
          {!doctor && item.status === "MENUNGGU_JADWAL" ? (
            waitingPayment ? (
              <Meta tone="warning" icon={ICON.unpaid} label="Menunggu pembayaran" />
            ) : (
              <Meta tone="success" icon={ICON.paid} label="Siap dijadwalkan" />
            )
          ) : null}
          <Meta
            tone="neutral"
            icon={item.status === "MENUNGGU_PROGRAM" ? ICON.ordered : ICON.updated}
            label={timing(item)}
          />
        </View>
      </View>
    </Pressable>
  );
}

function Meta({ tone, icon, label }: { tone: Tone; icon: Symbol; label: string }) {
  const color = tone === "neutral" ? colors.secondaryLabel : toneColors(tone).foreground;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <SymbolView name={icon} tintColor={color} size={13} weight="semibold" />
      <Text style={{ color, fontSize: 13, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}
