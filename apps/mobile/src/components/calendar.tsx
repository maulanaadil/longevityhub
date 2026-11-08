import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { Text, View, type ViewStyle } from "react-native";

import { Button } from "@/components/button";
import type { Symbol } from "@/components/list";
import { PressableScale } from "@/components/pressable-scale";
import { StatusPill } from "@/components/status-pill";
import type { AgendaItem, AgendaKind, CoachDay } from "@/lib/calendar";
import { toIsoDate, type HubClock } from "@/lib/format";
import { SCHEDULE_STATUS_LABEL, SCHEDULE_STATUS_TONE } from "@/lib/labels";
import { brand, category, colors, type } from "@/theme/colors";

const weekdayShort = new Intl.DateTimeFormat("id-ID", { weekday: "short" });
const dayLong = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long" });

export const KIND_STYLE: Record<AgendaKind, { tint: string; background: string; icon: Symbol; label: string }> = {
  VISIT: {
    tint: category.visit,
    background: category.visitTint,
    icon: { ios: "stethoscope", android: "stethoscope", web: "stethoscope" },
    label: "Kunjungan Hub",
  },
  COACHING: {
    tint: category.coaching,
    background: category.coachingTint,
    icon: { ios: "figure.walk", android: "directions_walk", web: "directions_walk" },
    label: "Coaching",
  },
  COMMUNITY: {
    tint: category.community,
    background: category.communityTint,
    icon: { ios: "person.3", android: "groups", web: "groups" },
    label: "Komunitas",
  },
};

const CHEVRON_LEFT: Symbol = { ios: "chevron.left", android: "chevron_left", web: "chevron_left" };
const CHEVRON_RIGHT: Symbol = { ios: "chevron.right", android: "chevron_right", web: "chevron_right" };

export function MonthBar({
  label,
  onPrevious,
  onNext,
  onToday,
}: {
  label: string;
  onPrevious: () => void;
  onNext: () => void;
  onToday?: () => void;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Text accessibilityRole="header" style={[type.section, { flex: 1, textTransform: "capitalize" }]}>
        {label}
      </Text>
      {onToday && (
        <PressableScale
          testID="calendar-today"
          accessibilityRole="button"
          onPress={onToday}
          style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: "center" }}>
          <Text style={{ color: brand.primary, fontSize: 15, fontWeight: "600" }}>Hari ini</Text>
        </PressableScale>
      )}
      <RoundIcon testID="calendar-previous" label="Minggu sebelumnya" icon={CHEVRON_LEFT} onPress={onPrevious} />
      <RoundIcon testID="calendar-next" label="Minggu berikutnya" icon={CHEVRON_RIGHT} onPress={onNext} />
    </View>
  );
}

function RoundIcon({ icon, label, onPress, testID }: { icon: Symbol; label: string; onPress: () => void; testID: string }) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: colors.surface,
        alignItems: "center",
        justifyContent: "center",
      }}>
      <SymbolView name={icon} tintColor={colors.label} size={16} />
    </PressableScale>
  );
}

export function WeekStrip({
  days,
  selected,
  today,
  agenda,
  coach,
  onSelect,
}: {
  days: Date[];
  selected: string;
  today: string;
  agenda: Map<string, AgendaItem[]>;
  coach: Map<string, CoachDay>;
  onSelect: (key: string) => void;
}) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 6 }}>
      {days.map((day) => {
        const key = toIsoDate(day);
        const items = agenda.get(key) ?? [];
        const coachFree = coach.get(key);
        const isSelected = key === selected;
        const isToday = key === today;
        const summary = [
          dayLong.format(day),
          items.length
            ? `${items.length} agenda: ${[...new Set(items.map((i) => KIND_STYLE[i.kind].label))].join(", ")}`
            : "tidak ada agenda",
          coachFree && !coachFree.booked ? "Health Coach tersedia" : null,
        ]
          .filter(Boolean)
          .join(", ");
        return (
          <PressableScale
            key={key}
            testID={`calendar-day-${key}`}
            accessibilityRole="tab"
            accessibilityLabel={summary}
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(key)}
            containerStyle={{ flex: 1 }}
            style={{
              minHeight: 84,
              paddingVertical: 10,
              borderRadius: 20,
              borderCurve: "continuous",
              alignItems: "center",
              justifyContent: "space-between",
              borderWidth: 1.5,
              borderColor: isSelected || isToday ? brand.primary : "transparent",
              backgroundColor: isSelected ? brand.primary : colors.surface,
            }}>
            <Text
              style={{
                fontSize: 12,
                fontWeight: "500",
                textTransform: "capitalize",
                color: isSelected ? brand.onPrimary : colors.secondaryLabel,
              }}>
              {weekdayShort.format(day).replace(".", "")}
            </Text>
            <Text
              style={{
                fontSize: 19,
                fontWeight: "600",
                fontVariant: ["tabular-nums"],
                color: isSelected ? brand.onPrimary : colors.label,
              }}>
              {day.getDate()}
            </Text>
            <DayMarkers items={items} coachFree={!!coachFree && !coachFree.booked} onPrimary={isSelected} />
          </PressableScale>
        );
      })}
    </View>
  );
}

/** Each kind has its own shape so the strip never relies on colour alone, even on the filled selected day. */
const MARKER_SHAPE: Record<AgendaKind, ViewStyle> = {
  VISIT: { borderRadius: 999 },
  COACHING: { borderRadius: 1.5 },
  COMMUNITY: { borderRadius: 1, transform: [{ rotate: "45deg" }], width: "80%", height: "80%" },
};

function KindMarker({ kind, color, size }: { kind: AgendaKind; color: string; size: number }) {
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View style={[{ width: "100%", height: "100%", backgroundColor: color }, MARKER_SHAPE[kind]]} />
    </View>
  );
}

function CoachRing({ color, size }: { color: string; size: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: color }} />;
}

function DayMarkers({ items, coachFree, onPrimary }: { items: AgendaItem[]; coachFree: boolean; onPrimary: boolean }) {
  const kinds = [...new Set(items.map((i) => i.kind))].slice(0, 3);
  return (
    <View style={{ height: 7, flexDirection: "row", gap: 3 }}>
      {kinds.map((kind) => (
        <KindMarker key={kind} kind={kind} size={7} color={onPrimary ? brand.onPrimary : KIND_STYLE[kind].tint} />
      ))}
      {coachFree && <CoachRing size={7} color={onPrimary ? brand.onPrimary : category.coaching} />}
    </View>
  );
}

export function CalendarLegend() {
  return (
    <View accessible style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 6 }}>
      {(Object.keys(KIND_STYLE) as AgendaKind[]).map((kind) => (
        <LegendItem key={kind} label={KIND_STYLE[kind].label}>
          <KindMarker kind={kind} size={9} color={KIND_STYLE[kind].tint} />
        </LegendItem>
      ))}
      <LegendItem label="Coach tersedia">
        <CoachRing size={9} color={category.coaching} />
      </LegendItem>
    </View>
  );
}

function LegendItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {children}
      <Text style={type.caption}>{label}</Text>
    </View>
  );
}

export function AgendaCard({ item, clock, onPress }: { item: AgendaItem; clock: HubClock; onPress?: () => void }) {
  const kind = KIND_STYLE[item.kind];
  const done = item.status === "SELESAI";
  const body = (
    <View style={{ flexDirection: "row", gap: 14 }}>
      <View style={{ width: 56, paddingTop: 2 }}>
        <Text style={{ color: colors.label, fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"] }}>
          {clock.time(item.startsAt)}
        </Text>
        <Text style={[type.caption, { fontVariant: ["tabular-nums"] }]}>{clock.time(item.endsAt)}</Text>
        <Text style={type.caption}>{clock.label}</Text>
      </View>
      <View
        style={{
          flex: 1,
          flexDirection: "row",
          gap: 12,
          padding: 14,
          borderRadius: 20,
          borderCurve: "continuous",
          backgroundColor: kind.background,
        }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            borderCurve: "continuous",
            backgroundColor: colors.background,
            alignItems: "center",
            justifyContent: "center",
          }}>
          <SymbolView name={kind.icon} tintColor={kind.tint} size={20} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: colors.label, fontSize: 16, fontWeight: "600", lineHeight: 21 }}>{item.title}</Text>
          <Text style={[type.caption, { color: colors.secondaryLabel }]}>{item.detail}</Text>
          {done && <StatusPill label={SCHEDULE_STATUS_LABEL.SELESAI} tone={SCHEDULE_STATUS_TONE.SELESAI} />}
        </View>
      </View>
    </View>
  );
  return onPress ? (
    <PressableScale
      testID={`agenda-${item.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${clock.time(item.startsAt)} sampai ${clock.time(item.endsAt)} ${clock.label}`}
      onPress={onPress}>
      {body}
    </PressableScale>
  ) : (
    <View testID={`agenda-${item.id}`} accessible>
      {body}
    </View>
  );
}

export function CoachReadyCard({
  coachName,
  day,
  zoneLabel,
  onBook,
}: {
  coachName: string;
  day: CoachDay;
  zoneLabel: string;
  onBook: () => void;
}) {
  const shown = day.times.slice(0, 6);
  const more = day.times.length - shown.length;
  return (
    <View
      testID="coach-ready"
      style={{
        gap: 12,
        padding: 18,
        borderRadius: 24,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: category.coachingTint,
        backgroundColor: colors.background,
      }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        {day.booked ? <KindMarker kind="COACHING" size={10} color={category.coaching} /> : <CoachRing size={10} color={category.coaching} />}
        <Text style={[type.section, { flex: 1 }]}>{day.booked ? `Sesi minggu program ke-${day.week} sudah dipesan` : "Health Coach siap"}</Text>
      </View>
      <Text style={type.subhead}>
        {day.booked
          ? `${coachName} masih punya waktu kosong bila Anda ingin memindahkan sesi. Jam dalam ${zoneLabel}.`
          : `${coachName} punya ${day.times.length} waktu kosong untuk sesi coaching 1:1. Jam dalam ${zoneLabel}.`}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {shown.map((time) => (
          <View
            key={time}
            style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: category.coachingTint }}>
            <Text style={{ color: category.coaching, fontSize: 14, fontWeight: "600", fontVariant: ["tabular-nums"] }}>
              {time.replace(":", ".")}
            </Text>
          </View>
        ))}
        {more > 0 && (
          <View style={{ paddingHorizontal: 12, paddingVertical: 7 }}>
            <Text style={[type.caption, { fontWeight: "600" }]}>{`+${more} lainnya`}</Text>
          </View>
        )}
      </View>
      <Button
        testID="coach-ready-book"
        label={day.booked ? "Pindahkan sesi" : "Pesan sesi coaching"}
        variant={day.booked ? "outline" : "primary"}
        onPress={onBook}
      />
    </View>
  );
}
