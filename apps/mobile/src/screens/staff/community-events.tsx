import { COMMUNITY_SESSION, type CommunityEventView } from "@repo/contracts";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { SectionList, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Title, TopBar } from "@/components/header";
import { CHEVRON } from "@/components/list";
import { PressableScale } from "@/components/pressable-scale";
import { Refresh, useScreenPadding } from "@/components/screen";
import { EmptyState, InlineError, LoadingState } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { useCommunityEvents } from "@/hooks/community/use-community";
import { formatDayMonth, formatTime } from "@/lib/format";
import { SCHEDULE_STATUS_LABEL } from "@/lib/labels";
import { useRole } from "@/lib/session";
import { brand, colors, type } from "@/theme/colors";

const DAY_MS = 86_400_000;
const weekday = new Intl.DateTimeFormat("id-ID", { weekday: "short" });

export const sessionEnd = (e: Pick<CommunityEventView, "startsAt" | "durationMinutes">) =>
  new Date(new Date(e.startsAt).getTime() + e.durationMinutes * 60_000);

export const timeRange = (e: Pick<CommunityEventView, "startsAt" | "durationMinutes">) =>
  `${formatTime(e.startsAt)}–${formatTime(sessionEnd(e))}`;

const mondayOf = (value: Date) => {
  const day = new Date(value.getFullYear(), value.getMonth(), value.getDate());
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return day;
};

const weekTitle = (monday: Date) => {
  const offset = Math.round((monday.getTime() - mondayOf(new Date()).getTime()) / (7 * DAY_MS));
  if (offset === 0) return "Minggu ini";
  if (offset === 1) return "Minggu depan";
  const sunday = new Date(monday.getTime() + 6 * DAY_MS);
  return `${formatDayMonth(monday)} – ${formatDayMonth(sunday)}`;
};

const byWeek = (events: CommunityEventView[]) => {
  const sections: { key: string; title: string; data: CommunityEventView[] }[] = [];
  for (const e of events) {
    const monday = mondayOf(new Date(e.startsAt));
    const key = monday.toISOString();
    const last = sections.at(-1);
    if (last?.key === key) last.data.push(e);
    else sections.push({ key, title: weekTitle(monday), data: [e] });
  }
  return sections;
};

export function CommunityEvents() {
  const { isHubAdmin, isCoach } = useRole();
  const canCreate = isHubAdmin || isCoach;
  const events = useCommunityEvents();
  const padding = useScreenPadding(true);
  const sections = byWeek(events.data ?? []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <SectionList
        testID="community-events"
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={{ ...padding, gap: 12 }}
        sections={sections}
        keyExtractor={(e) => e.eventId}
        stickySectionHeadersEnabled={false}
        refreshControl={<Refresh refreshing={events.isRefetching} onRefresh={() => events.refetch()} />}
        ListHeaderComponent={
          <View style={{ gap: 20, marginBottom: 8 }}>
            <Title
              subtitle={`Seminggu sekali di Hub, ${COMMUNITY_SESSION.durationMinutes / 60} jam: 1 jam edukasi, lalu 1 jam latihan bersama.`}>
              Sesi komunitas
            </Title>
            {canCreate && (
              <Button testID="community-create" label="Buat sesi" onPress={() => router.push("/new-community-event")} />
            )}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text accessibilityRole="header" style={[type.section, { marginTop: 8 }]}>
            {section.title}
          </Text>
        )}
        ListEmptyComponent={
          events.isLoading ? (
            <LoadingState />
          ) : events.error ? (
            <InlineError error={events.error} />
          ) : (
            <EmptyState
              testID="community-events-empty"
              title="Belum ada sesi komunitas"
              message={
                canCreate
                  ? "Buat sesi mingguan di Hub. Setiap member dengan program berjalan otomatis terdaftar."
                  : "Health Coach atau Admin Hub membuat sesi mingguan di Hub ini."
              }
            />
          )
        }
        renderItem={({ item }) => (
          <EventRow
            event={item}
            onPress={() => router.push({ pathname: "/community-event/[eventId]", params: { eventId: item.eventId } })}
          />
        )}
      />
    </View>
  );
}

function EventRow({ event, onPress }: { event: CommunityEventView; onPress: () => void }) {
  const cancelled = event.status === "DIBATALKAN";
  const start = new Date(event.startsAt);
  return (
    <PressableScale
      testID={`community-row-${event.eventId}`}
      accessibilityRole="button"
      accessibilityLabel={`${event.educationTopic}, ${weekday.format(start)} ${formatDayMonth(start)} ${timeRange(event)}`}
      onPress={onPress}
      style={{
        backgroundColor: colors.surface,
        borderRadius: 20,
        borderCurve: "continuous",
        padding: 16,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        opacity: cancelled ? 0.6 : 1,
      }}>
      <View
        style={{
          width: 56,
          paddingVertical: 8,
          borderRadius: 14,
          borderCurve: "continuous",
          backgroundColor: cancelled ? colors.fill : brand.primaryTint,
          alignItems: "center",
          gap: 2,
        }}>
        <Text style={{ color: cancelled ? colors.secondaryLabel : brand.primary, fontSize: 13, fontWeight: "600" }}>
          {weekday.format(start)}
        </Text>
        <Text style={{ color: colors.label, fontSize: 20, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
          {start.getDate()}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text numberOfLines={2} style={{ color: colors.label, fontSize: 17, fontWeight: "600" }}>
          {event.educationTopic}
        </Text>
        <Text numberOfLines={1} style={{ color: colors.secondaryLabel, fontSize: 15 }}>
          {`Latihan: ${event.exerciseFocus}`}
        </Text>
        <Text numberOfLines={1} style={{ color: colors.secondaryLabel, fontSize: 13, fontVariant: ["tabular-nums"] }}>
          {`${timeRange(event)} · ${event.location}`}
        </Text>
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
          {event.status === "TERJADWAL" ? (
            <StatusPill
              label={event.participantCount ? `${event.participantCount} peserta` : "Belum ada peserta"}
              tone={event.participantCount ? "primary" : "neutral"}
            />
          ) : (
            <StatusPill label={SCHEDULE_STATUS_LABEL[event.status]} tone={cancelled ? "neutral" : "success"} />
          )}
        </View>
      </View>
      <SymbolView name={CHEVRON} tintColor={colors.tertiaryLabel} size={14} weight="semibold" />
    </PressableScale>
  );
}
