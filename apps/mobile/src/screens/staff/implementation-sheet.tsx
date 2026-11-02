import { PROGRAM_WEEKS, type CommunityEventView } from "@repo/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Row, SectionLabel } from "@/components/card";
import { OptionRow } from "@/components/option-row";
import { PressableScale } from "@/components/pressable-scale";
import { EmptyState, ErrorState, InlineError, LoadingState } from "@/components/states";
import { useCommunityEvents } from "@/hooks/use-community";
import { scheduleImplementation, useProgramCache, useProgramDetail } from "@/hooks/use-program";
import { formatLocalDate, formatScheduleShort, parseLocalDate, toIsoDate } from "@/lib/format";
import { keys } from "@/lib/query";
import { brand, colors, type } from "@/theme/colors";

const DAY_MS = 86_400_000;
const START_CHOICES = 14;
const weekday = new Intl.DateTimeFormat("id-ID", { weekday: "short" });
const dayMonth = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });
const longDay = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long" });

const addDays = (day: string, n: number) => toIsoDate(new Date(parseLocalDate(day).getTime() + n * DAY_MS));

type Series = { seriesId: string; first: CommunityEventView; inPeriod: number };

const seriesOf = (events: CommunityEventView[], hubId: string, start: string, end: string): Series[] => {
  const now = Date.now();
  const groups = new Map<string, CommunityEventView[]>();
  for (const e of events) {
    if (e.hubId !== hubId || e.status !== "TERJADWAL" || new Date(e.startsAt).getTime() <= now) continue;
    groups.set(e.seriesId, [...(groups.get(e.seriesId) ?? []), e]);
  }
  return [...groups.entries()].map(([seriesId, list]) => {
    const sorted = list.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const inPeriod = sorted.filter((e) => {
      const day = toIsoDate(new Date(e.startsAt));
      return day >= start && day <= end;
    }).length;
    return { seriesId, first: sorted[0]!, inPeriod };
  });
};

export function ImplementationSheet({ programId }: { programId: string }) {
  const detail = useProgramDetail(programId);
  const events = useCommunityEvents();
  const cache = useProgramCache();
  const client = useQueryClient();
  const [today] = useState(() => toIsoDate(new Date()));
  const [startDate, setStartDate] = useState(today);
  const [seriesId, setSeriesId] = useState<string | null>(null);
  const endDate = addDays(startDate, PROGRAM_WEEKS * 7 - 1);

  const submit = useMutation({
    mutationFn: () => scheduleImplementation(programId, { startDate, seriesId: seriesId ?? undefined }),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache(view);
      client.invalidateQueries({ queryKey: keys.communityEvents });
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const program = detail.data;
  if (!program)
    return detail.error ? <ErrorState error={detail.error} onRetry={() => detail.refetch()} /> : <LoadingState />;

  const series = seriesOf(events.data ?? [], program.profile.hubId, startDate, endDate);
  const days = Array.from({ length: START_CHOICES }, (_, i) => addDays(today, i));

  return (
    <ScrollView
      testID="implementation-sheet"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 24, paddingTop: 32, gap: 20 }}>
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={[type.title, { fontSize: 26, lineHeight: 32 }]}>
          Jadwal pelaksanaan
        </Text>
        <Text style={type.subhead}>
          {`Program ${PROGRAM_WEEKS} minggu ${program.profile.fullName} bersama ${program.coach?.name ?? "Health Coach"}.`}
        </Text>
      </View>

      <SectionLabel>Tanggal mulai</SectionLabel>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, marginHorizontal: -24 }}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
        {days.map((day) => {
          const selected = day === startDate;
          const value = parseLocalDate(day);
          return (
            <PressableScale
              key={day}
              testID={`implementation-day-${day}`}
              accessibilityRole="radio"
              accessibilityLabel={day === today ? `Hari ini, ${longDay.format(value)}` : longDay.format(value)}
              accessibilityState={{ selected }}
              onPress={() => {
                setStartDate(day);
                setSeriesId(null);
              }}
              style={{
                minWidth: 76,
                minHeight: 48,
                paddingHorizontal: 14,
                paddingVertical: 10,
                alignItems: "center",
                justifyContent: "center",
                gap: 2,
                borderRadius: 14,
                borderCurve: "continuous",
                borderWidth: 1,
                borderColor: selected ? brand.primary : colors.border,
                backgroundColor: selected ? brand.primary : colors.card,
              }}>
              <Text style={{ color: selected ? brand.onPrimary : colors.secondaryLabel, fontSize: 13, fontWeight: "600" }}>
                {day === today ? "Hari ini" : weekday.format(value)}
              </Text>
              <Text style={{ color: selected ? brand.onPrimary : colors.label, fontSize: 17, fontWeight: "600" }}>
                {dayMonth.format(value)}
              </Text>
            </PressableScale>
          );
        })}
      </ScrollView>
      <View style={{ backgroundColor: colors.surface, borderRadius: 16, borderCurve: "continuous", padding: 16, gap: 10 }}>
        <Row label="Mulai" value={formatLocalDate(startDate)} testID="implementation-start" />
        <Row label="Berakhir" value={formatLocalDate(endDate)} testID="implementation-end" />
      </View>

      <SectionLabel>Sesi komunitas mingguan</SectionLabel>
      <Text style={[type.caption, { marginTop: -12 }]}>
        2 jam di Hub: 1 jam edukasi, lalu 1 jam latihan bersama. Member bergabung di setiap sesi seri ini selama periode
        program.
      </Text>
      {!events.data ? (
        events.error ? (
          <InlineError error={events.error} />
        ) : (
          <LoadingState />
        )
      ) : (
        <View style={{ gap: 12 }}>
          <OptionRow
            testID="implementation-series-none"
            label="Tanpa sesi komunitas"
            description="Tambahkan member ke sesi komunitas nanti dari tab Jadwal."
            selected={seriesId === null}
            onPress={() => setSeriesId(null)}
          />
          {series.map((s) => (
            <OptionRow
              key={s.seriesId}
              testID={`implementation-series-${s.seriesId}`}
              label={s.first.educationTopic}
              description={
                s.inPeriod > 0
                  ? `Mulai ${formatScheduleShort(s.first.startsAt)} · ${s.inPeriod} sesi dalam periode program`
                  : "Tidak ada sesi dalam periode program"
              }
              disabled={s.inPeriod === 0}
              selected={seriesId === s.seriesId}
              onPress={() => setSeriesId(s.seriesId)}
            />
          ))}
          {series.length === 0 && (
            <EmptyState
              testID="implementation-series-empty"
              title="Belum ada sesi komunitas"
              message="Buat sesi komunitas mingguan di tab Jadwal agar member bisa langsung bergabung."
            />
          )}
        </View>
      )}

      <InlineError error={submit.error} />
      <View style={{ gap: 10 }}>
        <Button testID="implementation-submit" label="Mulai program" loading={submit.isPending} onPress={() => submit.mutate()} />
        <Text style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18, textAlign: "center" }}>
          Member dan Health Coach mendapat notifikasi. Member lalu memilih jam coaching mingguan sendiri di aplikasi.
        </Text>
      </View>
    </ScrollView>
  );
}
