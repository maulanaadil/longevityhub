import { haptic } from "@repo/ui/native";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { AppState, Text, View } from "react-native";
import Animated, { FadeIn, LayoutAnimationConfig } from "react-native-reanimated";

import { Button } from "@/components/button";
import { AgendaCard, CalendarLegend, CoachReadyCard, KIND_STYLE, MonthBar, WeekStrip } from "@/components/calendar";
import { Title } from "@/components/header";
import { ListRow, ListSection } from "@/components/list";
import { Refresh, ScreenScroll } from "@/components/screen";
import { EmptyState, ErrorState, InlineError, LoadingState } from "@/components/states";
import { ApiError } from "@/config/http";
import { useCoachingOptions } from "@/hooks/coaching/use-coaching";
import { useMyCommunityEvents } from "@/hooks/community/use-community";
import { useMyProgram } from "@/hooks/program/use-program";
import { useMyHubTimezone, useMySchedules } from "@/hooks/schedules/use-my-schedules";
import {
  addDays,
  agendaByDay,
  agendaItems,
  coachDays,
  nextBusyDay,
  startOfWeek,
  weekDays,
  type AgendaItem,
} from "@/lib/calendar";
import { hubClock, parseLocalDate, toIsoDate } from "@/lib/format";
import { EASE_OUT, useStepEnter } from "@/lib/motion";
import { type } from "@/theme/colors";

const monthYear = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" });
const dayLong = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long" });
const DAY_ENTER = FadeIn.duration(160).easing(EASE_OUT);
const UPCOMING_LIMIT = 5;

const isCode = (error: unknown, code: string) => error instanceof ApiError && error.code === code;

const openItem = (item: AgendaItem) => {
  if (item.kind === "COACHING") return () => router.push("/schedule/coaching");
  if (item.kind === "COMMUNITY") return () => router.push("/schedule/community");
  return undefined;
};

export function MemberScheduleScreen() {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setToday(new Date());
    });
    return () => sub.remove();
  }, []);
  const [{ key: picked, back: weekBack }, setPick] = useState<{ key?: string; back: boolean }>({ back: false });
  const weekEnter = useStepEnter(weekBack);
  const timeZone = useMyHubTimezone().data;
  const clock = useMemo(() => (timeZone ? hubClock(timeZone) : undefined), [timeZone]);

  const program = useMyProgram();
  const running = program.data?.status === "BERJALAN";
  const schedules = useMySchedules();
  const community = useMyCommunityEvents(running);
  const coaching = useCoachingOptions(running);

  const agenda = useMemo(
    () => (clock ? agendaByDay(agendaItems(schedules.data ?? [], community.data ?? []), clock) : new Map<string, AgendaItem[]>()),
    [schedules.data, community.data, clock],
  );
  const coach = useMemo(() => coachDays(coaching.data), [coaching.data]);

  const programError = isCode(program.error, "PROGRAM_NOT_FOUND") ? null : program.error;
  const partialError = programError ?? community.error ?? coaching.error;

  const refresh = () => {
    schedules.refetch();
    program.refetch();
    if (running) {
      community.refetch();
      coaching.refetch();
    }
  };

  const select = (key: string, back = false) => {
    haptic.selection();
    setPick({ key, back });
  };

  if (isCode(schedules.error, "REGISTRATION_NOT_FOUND"))
    return (
      <ScreenScroll testID="member-schedule">
        <Title>Jadwal</Title>
        <EmptyState
          testID="schedule-unregistered"
          icon={{ ios: "calendar", android: "event", web: "event" }}
          title="Jadwal belum tersedia"
          message="Jadwal kunjungan dan sesi Anda muncul di sini setelah pendaftaran selesai."
        />
      </ScreenScroll>
    );
  if (schedules.error && schedules.data === undefined)
    return <ErrorState error={schedules.error} onRetry={() => schedules.refetch()} />;
  if (schedules.data === undefined || !clock) return <LoadingState />;

  const todayKey = clock.dayKey(today);
  const selected = picked ?? todayKey;
  const weekStart = startOfWeek(parseLocalDate(selected));
  const shiftWeek = (weeks: number) => select(toIsoDate(addDays(weekStart, weeks * 7)), weeks < 0);
  const dayItems = agenda.get(selected) ?? [];
  const coachDay = selected >= todayKey ? coach.get(selected) : undefined;
  const nextDay = nextBusyDay(selected, agenda, coach);
  const upcoming = [...agenda.values()]
    .flat()
    .filter((item) => item.status === "TERJADWAL" && item.startsAt > today)
    .slice(0, UPCOMING_LIMIT);
  const refreshing = [schedules, program, community, coaching].some((q) => q.isRefetching);

  return (
    <ScreenScroll testID="member-schedule" refreshControl={<Refresh refreshing={refreshing} onRefresh={refresh} />}>
      <Title subtitle="Agenda Anda di Hub dan waktu kosong Health Coach.">Jadwal</Title>

      {partialError && (
        <View testID="schedule-partial-error" style={{ gap: 10 }}>
          <InlineError error={partialError} />
          <Button label="Coba lagi" variant="secondary" onPress={refresh} />
        </View>
      )}

      <View style={{ gap: 14 }}>
        <MonthBar
          label={monthYear.format(parseLocalDate(selected))}
          onPrevious={() => shiftWeek(-1)}
          onNext={() => shiftWeek(1)}
          onToday={toIsoDate(startOfWeek(parseLocalDate(todayKey))) === toIsoDate(weekStart) ? undefined : () => select(todayKey, todayKey < selected)}
        />
        <LayoutAnimationConfig skipEntering>
          <Animated.View key={toIsoDate(weekStart)} entering={weekEnter}>
            <WeekStrip
              days={weekDays(weekStart)}
              selected={selected}
              today={todayKey}
              agenda={agenda}
              coach={coach}
              onSelect={(key) => select(key)}
            />
          </Animated.View>
        </LayoutAnimationConfig>
        <CalendarLegend />
      </View>

      <Animated.View key={selected} entering={DAY_ENTER} style={{ gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
          <Text accessibilityRole="header" style={[type.section, { flex: 1 }]}>
            {selected === todayKey ? "Hari ini" : dayLong.format(parseLocalDate(selected))}
          </Text>
          <Text style={type.caption}>{dayItems.length ? `${dayItems.length} agenda` : ""}</Text>
        </View>

        {dayItems.length ? (
          dayItems.map((item) => <AgendaCard key={item.id} item={item} clock={clock} onPress={openItem(item)} />)
        ) : (
          <View testID="agenda-empty" style={{ gap: 12 }}>
            <Text style={type.subhead}>
              {coachDay && !coachDay.booked
                ? "Belum ada agenda, tetapi Health Coach Anda punya waktu kosong."
                : "Tidak ada agenda."}
            </Text>
            {nextDay && (
              <Button
                testID="agenda-next"
                label={`Lihat ${dayLong.format(parseLocalDate(nextDay))}`}
                variant="secondary"
                onPress={() => select(nextDay)}
              />
            )}
          </View>
        )}

        {coachDay && (
          <CoachReadyCard
            coachName={coaching.data?.coach.name ?? "Health Coach Anda"}
            day={coachDay}
            zoneLabel={clock.label}
            onBook={() => router.push({ pathname: "/schedule/coaching", params: { date: selected } })}
          />
        )}
      </Animated.View>

      {upcoming.length > 0 && (
        <ListSection title="Agenda berikutnya">
          {upcoming.map((item) => (
            <ListRow
              key={item.id}
              testID={`upcoming-${item.id}`}
              icon={KIND_STYLE[item.kind].icon}
              iconTint={KIND_STYLE[item.kind].tint}
              label={item.title}
              subtitle={clock.schedule(item.startsAt)}
              onPress={() => select(clock.dayKey(item.startsAt))}
            />
          ))}
        </ListSection>
      )}
    </ScreenScroll>
  );
}
