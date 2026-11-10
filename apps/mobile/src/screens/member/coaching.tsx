import { LocalDate, type CoachingOptions } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";

import { Button } from "@/components/button";
import { SectionLabel } from "@/components/card";
import { Chip } from "@/components/chip";
import { Title, TopBar } from "@/components/header";
import { ListRow, ListSection } from "@/components/list";
import { Refresh, ScreenScroll } from "@/components/screen";
import { EmptyState, ErrorState, InlineError, LoadingState } from "@/components/states";
import { useCoachingOptions } from "@/hooks/coaching/use-coaching";
import { useMemberProgramCache } from "@/hooks/program/use-program";
import { ApiError } from "@/config/http";
import { hubClock, parseLocalDate, type HubClock } from "@/lib/format";
import { useResultEnter } from "@/lib/motion";
import { brand, colors, type } from "@/theme/colors";
import { api } from "@/services";

const weekday = new Intl.DateTimeFormat("id-ID", { weekday: "short" });
const dayMonth = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });
const longDay = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long" });

type Week = CoachingOptions["weeks"][number];

const weekStatus = (w: Week, clock: HubClock) => {
  if (!w.session) return "Belum dipesan";
  if (w.session.status === "SELESAI") return "Selesai";
  const startsAt = new Date(w.session.startsAt);
  return `${clock.dayMonth(startsAt)}, ${clock.time(startsAt)} ${clock.label}`;
};

export function CoachingScreen() {
  const options = useCoachingOptions();
  const cache = useMemberProgramCache();
  const params = useLocalSearchParams();
  const [date, setDate] = useState(() => {
    const requested = LocalDate.safeParse(params.date);
    return requested.success ? requested.data : undefined;
  });
  const [time, setTime] = useState<string>();

  const page = useRef<ScrollView>(null);
  const scroll = useRef<ScrollView>(null);
  const scrolledTo = useRef<string>(undefined);

  const data = options.data;
  const exact = data?.days.find((d) => d.date === date);
  const nearest = date ? (data?.days.find((d) => d.date > date) ?? data?.days.at(-1)) : undefined;
  const day = exact ?? nearest ?? data?.days[0];
  const requestedFull = !!date && !!data && !exact;
  const chosenTime = exact && time && exact.times.includes(time) ? time : undefined;
  const week = day && data?.weeks[day.week - 1];
  const moving = week?.session?.status === "TERJADWAL";

  const submit = useMutation({
    mutationFn: () => api.member.v1.coaching.bookSession({ date: exact!.date, time: chosenTime! }),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache();
      setDate(undefined);
      setTime(undefined);
      options.refetch();
      page.current?.scrollTo({ y: 0, animated: true });
    },
    onError: (error) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (error instanceof ApiError && (error.code === "SLOT_UNAVAILABLE" || error.code === "COACHING_WEEK_TAKEN")) {
        setTime(undefined);
        options.refetch();
      }
    },
  });

  if (options.isPending) return <LoadingState />;
  if (options.isError) return <ErrorState error={options.error} onRetry={() => options.refetch()} />;

  const o = options.data;
  const clock = hubClock(o.timezone);
  const upcoming = o.weeks.filter((w) => w.session?.status === "TERJADWAL");

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <ScreenScroll
        ref={page}
        testID="coaching"
        hasTopBar
        refreshControl={<Refresh refreshing={options.isRefetching} onRefresh={() => options.refetch()} />}>
        <Title subtitle={`${o.durationMinutes} menit 1:1 dengan ${o.coach.name} di Hub, sekali di setiap minggu program.`}>
          Sesi coaching
        </Title>

        <BookedSessions weeks={upcoming} clock={clock} />

        {!day ? (
          <EmptyState
            testID="coaching-full"
            title="Belum ada jam kosong"
            message={`Jadwal ${o.coach.name} untuk dua minggu ke depan sudah penuh. Coba lagi besok atau hubungi Health Coach Anda.`}
          />
        ) : (
          <>
            <SectionLabel>Hari</SectionLabel>
            {requestedFull && date && (
              <Text testID="coaching-requested-full" style={type.subhead}>
                {`Tidak ada jam kosong lagi pada ${longDay.format(parseLocalDate(date))}. Kami tampilkan hari terdekat yang masih kosong.`}
              </Text>
            )}
            <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {o.days.map((d) => {
                const selected = d.date === day.date;
                const value = parseLocalDate(d.date);
                return (
                  <View
                    key={d.date}
                    onLayout={(e) => {
                      if (!selected || scrolledTo.current === d.date) return;
                      scrolledTo.current = d.date;
                      scroll.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 24), animated: false });
                    }}>
                    <Chip
                      testID={`coaching-day-${d.date}`}
                      label={`${longDay.format(value)}, minggu ${d.week}`}
                      selected={selected}
                      onPress={() => {
                        setDate(d.date);
                        setTime(undefined);
                      }}>
                      <Text style={{ color: selected ? brand.onPrimary : colors.secondaryLabel, fontSize: 13, fontWeight: "600" }}>
                        {weekday.format(value)}
                      </Text>
                      <Text style={{ color: selected ? brand.onPrimary : colors.label, fontSize: 17, fontWeight: "600" }}>
                        {dayMonth.format(value)}
                      </Text>
                      <Text style={{ color: selected ? brand.onPrimary : colors.secondaryLabel, fontSize: 11 }}>
                        {`Mg ${d.week}`}
                      </Text>
                    </Chip>
                  </View>
                );
              })}
            </ScrollView>

            <SectionLabel>{`Jam (${clock.label})`}</SectionLabel>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {day.times.map((t) => (
                <Chip
                  key={t}
                  testID={`coaching-time-${t.replace(":", "")}`}
                  label={`Pukul ${t}`}
                  selected={t === chosenTime}
                  onPress={() => {
                    setDate(day.date);
                    setTime(t);
                  }}>
                  <Text
                    style={{
                      color: t === chosenTime ? brand.onPrimary : colors.label,
                      fontSize: 17,
                      fontWeight: "600",
                      fontVariant: ["tabular-nums"],
                    }}>
                    {t}
                  </Text>
                </Chip>
              ))}
            </View>

            <InlineError error={submit.error} />
            <View style={{ gap: 10 }}>
              <Button
                testID="coaching-submit"
                label={moving ? `Pindahkan sesi minggu ${day.week}` : `Pesan sesi minggu ${day.week}`}
                disabled={!chosenTime}
                loading={submit.isPending}
                onPress={() => submit.mutate()}
              />
              <Text style={{ color: colors.secondaryLabel, fontSize: 13, textAlign: "center", lineHeight: 18 }}>
                {chosenTime
                  ? `${longDay.format(parseLocalDate(day.date))} pukul ${chosenTime}.${moving ? " Jadwal lama di minggu ini diganti." : ""}`
                  : "Pilih jam dulu untuk melanjutkan. Jam yang sudah terisi tidak ditampilkan."}
              </Text>
            </View>
          </>
        )}

        <ListSection title="12 minggu program">
          {o.weeks.map((w) => (
            <ListRow
              key={w.week}
              label={`Minggu ${w.week}`}
              subtitle={`${dayMonth.format(parseLocalDate(w.startDate))}–${dayMonth.format(parseLocalDate(w.endDate))} · ${weekStatus(w, clock)}`}
            />
          ))}
        </ListSection>
      </ScreenScroll>
    </View>
  );
}

/** Re-keyed by the booked times, so a new booking settles in while opening the screen stays still. */
function BookedSessions({ weeks, clock }: { weeks: Week[]; clock: HubClock }) {
  const enter = useResultEnter();
  return (
    <LayoutAnimationConfig skipEntering>
      {weeks.length > 0 && (
        <Animated.View key={weeks.map((w) => w.session!.startsAt).join()} entering={enter}>
          <ListSection title="Sudah dipesan">
            {weeks.map((w) => (
              <ListRow
                key={w.week}
                testID={`coaching-booked-${w.week}`}
                label={`Minggu ${w.week}`}
                value={clock.schedule(new Date(w.session!.startsAt))}
              />
            ))}
          </ListSection>
        </Animated.View>
      )}
    </LayoutAnimationConfig>
  );
}
