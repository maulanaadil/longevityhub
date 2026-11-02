import type {
  HealthStatus,
  ScreeningQueueFilter,
  ScreeningQueueItem,
  ScreeningQueueSort,
  ScreeningStatus,
} from "@repo/contracts";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState, type ReactNode } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FilterChips } from "@/components/filter-chips";
import type { Symbol } from "@/components/list";
import { PressableScale } from "@/components/pressable-scale";
import { Refresh } from "@/components/screen";
import { SearchField } from "@/components/search-field";
import { NotificationBell } from "@/components/notification-bell";
import { Segmented } from "@/components/segmented";
import { toneColors, type Tone } from "@/components/status-pill";
import { EmptyState, InlineError, LoadingState } from "@/components/states";
import { useScreeningQueue } from "@/hooks/screening/use-screening";
import { formatDayMonth, formatRelativeDay, formatTime } from "@/lib/format";
import { HEALTH_STATUS_LABEL, HEALTH_STATUS_TONE, SCREENING_FILTERS } from "@/lib/labels";
import { useRole } from "@/lib/session";
import { brand, colors, type } from "@/theme/colors";

const GUTTER = 24;
const TILE = 64;

type Search = { q: string; filter: ScreeningQueueFilter; health: HealthStatus | "SEMUA" };

const WAITING_FILTERS: { value: ScreeningQueueFilter; label: string }[] = [
  { value: "SEMUA", label: "Semua" },
  { value: "HARI_INI", label: "Hari ini" },
  { value: "BELUM_DIJADWALKAN", label: "Tanpa jadwal" },
  { value: "LEWAT_TENGGAT", label: "Lewat tenggat" },
];

const RESULT_FILTERS: { value: HealthStatus | "SEMUA"; label: string }[] = [
  { value: "SEMUA", label: "Semua" },
  { value: "HIJAU", label: "Hijau" },
  { value: "KUNING", label: "Kuning" },
  { value: "MERAH", label: "Merah" },
];

const SORT_LABEL: Record<ScreeningQueueSort, string> = { TERLAMA: "Terlama", TERBARU: "Terbaru" };

const HEALTH_ICON: Record<HealthStatus, Symbol> = {
  HIJAU: { ios: "checkmark.circle.fill", android: "check_circle", web: "check_circle" },
  KUNING: { ios: "exclamationmark.triangle.fill", android: "warning", web: "warning" },
  MERAH: { ios: "xmark.octagon.fill", android: "dangerous", web: "dangerous" },
};

const WAITING_EMPTY: Record<ScreeningQueueFilter, { title: string; message: string }> = {
  SEMUA: {
    title: "Tidak ada skrining menunggu",
    message:
      "Calon Member muncul di sini setelah Admin Hub memverifikasi datanya. Skrining maks. 2 hari kerja setelahnya.",
  },
  HARI_INI: {
    title: "Tidak ada kedatangan hari ini",
    message: "Calon Member yang dijadwalkan datang hari ini muncul di sini, urut dari jam paling awal.",
  },
  BELUM_DIJADWALKAN: {
    title: "Semua sudah punya jadwal",
    message: "Calon Member yang belum memilih jam kedatangan muncul di sini.",
  },
  LEWAT_TENGGAT: {
    title: "Tidak ada yang lewat tenggat",
    message: "Semua skrining masih dalam tenggat 2 hari kerja.",
  },
};

const emptyState = (status: ScreeningStatus, search: Search) => {
  if (search.q) {
    const filtered = status === "MENUNGGU_SKRINING" ? search.filter !== "SEMUA" : search.health !== "SEMUA";
    return {
      title: `Tidak ada hasil untuk “${search.q}”`,
      message: filtered
        ? "Periksa ejaan, atau pilih Semua untuk mencari di seluruh daftar."
        : "Periksa ejaan, atau cari dengan Member ID, misalnya 2611-00001.",
    };
  }
  if (status === "MENUNGGU_SKRINING") return WAITING_EMPTY[search.filter];
  return search.health === "SEMUA"
    ? { title: "Belum ada skrining selesai", message: "Skrining yang sudah Anda putuskan muncul di sini." }
    : {
        title: `Belum ada hasil ${RESULT_FILTERS.find((f) => f.value === search.health)!.label}`,
        message: "Skrining dengan status ini muncul di sini setelah Anda memutuskannya.",
      };
};

const useDebounced = (value: string, ms = 300) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
};

export function ScreeningQueue() {
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<ScreeningStatus>("MENUNGGU_SKRINING");
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<ScreeningQueueFilter>("SEMUA");
  const [health, setHealth] = useState<HealthStatus | "SEMUA">("SEMUA");
  const [sort, setSort] = useState<Record<ScreeningStatus, ScreeningQueueSort>>({
    MENUNGGU_SKRINING: "TERLAMA",
    SELESAI: "TERBARU",
  });
  const [scrolled, setScrolled] = useState(false);
  const q = useDebounced(text.trim());
  const waiting = status === "MENUNGGU_SKRINING";
  const queue = useScreeningQueue(
    status,
    waiting
      ? { q: q || undefined, filter: filter === "SEMUA" ? undefined : filter, sort: sort[status] }
      : { q: q || undefined, healthStatus: health === "SEMUA" ? undefined : health, sort: sort[status] },
  );
  const byVisitTime = waiting && filter === "HARI_INI";
  const { user } = useRole();
  const showHub = (user?.hubIds.length ?? 0) > 1;
  const items = queue.data ?? [];
  const toggleSort = () =>
    setSort((current) => ({ ...current, [status]: current[status] === "TERLAMA" ? "TERBARU" : "TERLAMA" }));

  return (
    <View testID="screening-queue" style={{ flex: 1, backgroundColor: colors.background }}>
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
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            maxFontSizeMultiplier={1.4}
            style={[type.title, { flex: 1 }]}>
            Skrining
          </Text>
          {byVisitTime ? null : (
            <SortButton
              label={SORT_LABEL[sort[status]]}
              hint={waiting ? "Menurut waktu verifikasi" : "Menurut waktu keputusan"}
              onPress={toggleSort}
            />
          )}
          <NotificationBell />
        </View>
        <Segmented value={status} options={SCREENING_FILTERS} onChange={setStatus} testIDPrefix="screening-filter" />
        <SearchField
          testID="screening-search"
          value={text}
          onChangeText={setText}
          placeholder="Cari nama atau Member ID"
          accessibilityLabel="Cari Calon Member"
        />
        {waiting ? (
          <FilterChips
            value={filter}
            options={WAITING_FILTERS}
            onChange={setFilter}
            accessibilityLabel="Saring daftar menunggu"
            testIDPrefix="screening-chip"
            bleed={GUTTER}
          />
        ) : (
          <FilterChips
            value={health}
            options={RESULT_FILTERS}
            onChange={setHealth}
            accessibilityLabel="Saring hasil skrining"
            testIDPrefix="screening-chip"
            bleed={GUTTER}
          />
        )}
      </View>
      <FlatList
        testID="screening-list"
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, opacity: queue.isPlaceholderData ? 0.5 : 1 }}
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: 8, paddingBottom: 48 }}
        data={items}
        keyExtractor={(i) => i.screeningId}
        scrollEventThrottle={16}
        onScroll={(e) => {
          const next = e.nativeEvent.contentOffset.y > 2;
          if (next !== scrolled) setScrolled(next);
        }}
        refreshControl={
          <Refresh
            refreshing={queue.isRefetching && !queue.isFetchingNextPage && !queue.isPlaceholderData}
            onRefresh={() => queue.refetch()}
          />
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
            <EmptyState {...emptyState(status, { q, filter, health })} testID="screening-queue-empty" />
          )
        }
        renderItem={({ item, index }) => (
          <ScreeningRow
            item={item}
            showHub={showHub}
            myUserId={user?.id}
            first={index === 0}
            last={index === items.length - 1}
          />
        )}
      />
    </View>
  );
}

function SortButton({ label, hint, onPress }: { label: string; hint: string; onPress: () => void }) {
  return (
    <PressableScale
      testID="screening-sort"
      accessibilityRole="button"
      accessibilityLabel={`Urutkan: ${label}`}
      accessibilityHint={`${hint}. Ketuk untuk membalik urutan.`}
      onPress={onPress}
      style={{
        minHeight: 40,
        paddingHorizontal: 14,
        borderRadius: 999,
        backgroundColor: colors.fill,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
      }}>
      <SymbolView
        name={{ ios: "arrow.up.arrow.down", android: "swap_vert", web: "swap_vert" }}
        tintColor={colors.label}
        size={14}
        weight="semibold"
      />
      <Text style={{ color: colors.label, fontSize: 15, fontWeight: "600" }}>{label}</Text>
    </PressableScale>
  );
}

function RowSeparator() {
  return (
    <View style={{ backgroundColor: colors.surface }}>
      <View style={{ height: 1, marginLeft: 14 + TILE + 12, backgroundColor: colors.hairline }} />
    </View>
  );
}

type RowProps = { item: ScreeningQueueItem; showHub: boolean; myUserId?: string; first: boolean; last: boolean };

function ScreeningRow({ item, showHub, myUserId, first, last }: RowProps) {
  const waiting = item.status === "MENUNGGU_SKRINING";
  const officer = item.visit && item.visit.officer.userId !== myUserId ? item.visit.officer.name : null;
  const details = [item.memberNumber, showHub ? item.hubName : null, officer].filter(Boolean).join(" · ");
  const radius = 20;

  return (
    <Pressable
      testID={`screening-row-${item.screeningId}`}
      accessibilityRole="button"
      accessibilityLabel={rowLabel(item, officer)}
      onPress={() => router.push({ pathname: "/screening/[screeningId]", params: { screeningId: item.screeningId } })}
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
        alignItems: "center",
        gap: 12,
      })}>
      {waiting ? (
        <VisitTile startsAt={item.visit?.startsAt} />
      ) : (
        item.healthStatus && <HealthTile status={item.healthStatus} />
      )}
      <View style={{ flex: 1, gap: 4 }}>
        <Text numberOfLines={1} style={{ color: colors.label, fontSize: 17, fontWeight: "600" }}>
          {item.fullName}
        </Text>
        {!waiting && item.healthStatus ? (
          <Text
            style={{
              color: toneColors(HEALTH_STATUS_TONE[item.healthStatus]).foreground,
              fontSize: 15,
              fontWeight: "600",
            }}>
            {HEALTH_STATUS_LABEL[item.healthStatus]}
          </Text>
        ) : null}
        {details ? (
          <Text numberOfLines={1} style={{ color: colors.secondaryLabel, fontSize: 15, fontVariant: ["tabular-nums"] }}>
            {details}
          </Text>
        ) : null}
        {waiting ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 4 }}>
            {item.healthInfoSubmitted ? (
              <Meta tone="success" icon={READY_ICON} label="Siap diperiksa" />
            ) : (
              <Meta tone="neutral" icon={WAITING_INFO_ICON} label="Info belum diisi" />
            )}
            {item.overdue ? (
              <Meta tone="warning" icon={OVERDUE_ICON} label="Lewat tenggat" />
            ) : !item.visit ? (
              <Meta tone="neutral" icon={DUE_ICON} label={`Tenggat ${formatDayMonth(item.dueAt)}`} />
            ) : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const rowLabel = (item: ScreeningQueueItem, officer: string | null) => {
  if (item.status === "SELESAI") {
    return [item.fullName, item.memberNumber, item.healthStatus ? HEALTH_STATUS_LABEL[item.healthStatus] : null]
      .filter(Boolean)
      .join(", ");
  }
  const visit = item.visit
    ? `Datang ${formatRelativeDay(item.visit.startsAt)} pukul ${formatTime(item.visit.startsAt)}`
    : "Belum ada jadwal kedatangan";
  return [
    item.fullName,
    item.memberNumber,
    visit,
    officer ? `dengan ${officer}` : null,
    item.healthInfoSubmitted ? "Siap diperiksa" : "Info kesehatan belum diisi",
    item.overdue ? "Lewat tenggat" : `Tenggat ${formatDayMonth(item.dueAt)}`,
  ]
    .filter(Boolean)
    .join(", ");
};

const READY_ICON: Symbol = { ios: "checkmark.circle.fill", android: "check_circle", web: "check_circle" };
const WAITING_INFO_ICON: Symbol = { ios: "hourglass", android: "hourglass_empty", web: "hourglass_empty" };
const OVERDUE_ICON: Symbol = { ios: "exclamationmark.circle.fill", android: "error", web: "error" };
const DUE_ICON: Symbol = { ios: "clock", android: "schedule", web: "schedule" };

function Meta({ tone, icon, label }: { tone: Tone; icon: Symbol; label: string }) {
  const color = tone === "neutral" ? colors.secondaryLabel : toneColors(tone).foreground;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <SymbolView name={icon} tintColor={color} size={13} weight="semibold" />
      <Text style={{ color, fontSize: 13, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

function Tile({ background, children }: { background: string; children: ReactNode }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: TILE,
        minHeight: TILE,
        paddingHorizontal: 4,
        paddingVertical: 8,
        borderRadius: 16,
        borderCurve: "continuous",
        backgroundColor: background,
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
      }}>
      {children}
    </View>
  );
}

function VisitTile({ startsAt }: { startsAt?: string }) {
  if (!startsAt) {
    return (
      <Tile background={colors.fill}>
        <SymbolView
          name={{ ios: "calendar.badge.exclamationmark", android: "event_busy", web: "event_busy" }}
          tintColor={colors.secondaryLabel}
          size={22}
        />
      </Tile>
    );
  }
  const day = formatRelativeDay(startsAt);
  const today = day === "Hari ini";
  const past = !today && new Date(startsAt) < new Date();
  const foreground = today ? brand.onPrimary : past ? colors.secondaryLabel : brand.primary;
  return (
    <Tile background={today ? brand.primary : past ? colors.fill : brand.primaryTint}>
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={{ color: foreground, fontSize: 17, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
        {formatTime(startsAt)}
      </Text>
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={{ color: foreground, fontSize: 12, fontWeight: "500" }}>
        {day}
      </Text>
    </Tile>
  );
}

function HealthTile({ status }: { status: HealthStatus }) {
  const { background, foreground } = toneColors(HEALTH_STATUS_TONE[status]);
  return (
    <Tile background={background}>
      <SymbolView name={HEALTH_ICON[status]} tintColor={foreground} size={26} />
    </Tile>
  );
}
