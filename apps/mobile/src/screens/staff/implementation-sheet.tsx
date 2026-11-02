import { PROGRAM_WEEKS, type CommunityEventView } from "@repo/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Row, SectionLabel } from "@/components/card";
import { PressableScale } from "@/components/pressable-scale";
import { EmptyState, ErrorState, InlineError, LoadingState } from "@/components/states";
import { useCommunityEvents } from "@/hooks/community/use-community";
import { useProgramCache, useProgramDetail } from "@/hooks/program/use-program";
import { formatLocalDate, formatScheduleShort, parseLocalDate, toIsoDate } from "@/lib/format";
import { keys } from "@/lib/query";
import { brand, colors, type } from "@/theme/colors";
import { api } from "@/services";

const DAY_MS = 86_400_000;
const START_CHOICES = 14;
const weekday = new Intl.DateTimeFormat("id-ID", { weekday: "short" });
const dayMonth = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });
const longDay = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long" });

const addDays = (day: string, n: number) => toIsoDate(new Date(parseLocalDate(day).getTime() + n * DAY_MS));

const firstSessionFrom = (events: CommunityEventView[], hubId: string, start: string, end: string) => {
  const now = Date.now();
  return events
    .filter((e) => {
      const day = toIsoDate(new Date(e.startsAt));
      return e.hubId === hubId && e.status === "TERJADWAL" && new Date(e.startsAt).getTime() > now && day >= start && day <= end;
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
};

export function ImplementationSheet({ programId }: { programId: string }) {
  const detail = useProgramDetail(programId);
  const events = useCommunityEvents();
  const cache = useProgramCache();
  const client = useQueryClient();
  const [today] = useState(() => toIsoDate(new Date()));
  const [startDate, setStartDate] = useState(today);
  const endDate = addDays(startDate, PROGRAM_WEEKS * 7 - 1);

  const submit = useMutation({
    mutationFn: () => api.member.v1.program.scheduleImplementation(programId, { startDate }),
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

  const nextSession = firstSessionFrom(events.data ?? [], program.profile.hubId, startDate, endDate);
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
              onPress={() => setStartDate(day)}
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
        2 jam di Hub: 1 jam edukasi, lalu 1 jam latihan bersama. Member otomatis terdaftar di setiap sesi selama periode
        program, termasuk sesi yang dibuat Health Coach nanti.
      </Text>
      {!events.data ? (
        events.error ? (
          <InlineError error={events.error} />
        ) : (
          <LoadingState />
        )
      ) : nextSession ? (
        <View style={{ backgroundColor: colors.surface, borderRadius: 16, borderCurve: "continuous", padding: 16, gap: 10 }}>
          <Row label="Sesi pertama" value={formatScheduleShort(nextSession.startsAt)} testID="implementation-first-session" />
          <Row label="Topik" value={nextSession.educationTopic} />
        </View>
      ) : (
        <EmptyState
          testID="implementation-sessions-empty"
          title="Belum ada sesi komunitas"
          message="Member otomatis terdaftar begitu Health Coach membuat sesi mingguan di tab Jadwal."
        />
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
