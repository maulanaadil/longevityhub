import type { ScreeningVisitOptions } from "@repo/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card, Row, SectionLabel } from "@/components/card";
import { Chip } from "@/components/chip";
import { Title, TopBar } from "@/components/header";
import { OptionRow } from "@/components/option-row";
import { ScreenScroll } from "@/components/screen";
import { EmptyState, ErrorState, InlineError, LoadingState } from "@/components/states";
import { useScreeningVisitOptions } from "@/hooks/schedules/use-my-schedules";
import { ApiError } from "@/config/http";
import { formatDueDate, formatScheduleLong, parseLocalDate } from "@/lib/format";
import { keys } from "@/lib/query";
import { brand, colors } from "@/theme/colors";
import { api } from "@/services";

const weekday = new Intl.DateTimeFormat("id-ID", { weekday: "short" });
const dayMonth = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });
const longDay = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long" });

export function ScreeningVisitScreen() {
  const [pickedDoctor, setPickedDoctor] = useState<string>();
  const options = useScreeningVisitOptions(pickedDoctor);
  const client = useQueryClient();
  const [date, setDate] = useState<string>();
  const [time, setTime] = useState<string>();

  const data = options.data;
  const doctorUserId = data?.current?.officer.userId ?? pickedDoctor ?? data?.doctorUserId ?? undefined;
  const day = data?.days.find((d) => d.date === date) ?? data?.days[0];

  const submit = useMutation({
    mutationFn: () => api.member.v1.schedules.bookScreeningVisit({ date: day!.date, time: time!, doctorUserId }),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      client.invalidateQueries({ queryKey: keys.mySchedules });
      client.invalidateQueries({ queryKey: keys.registration });
      router.back();
    },
    onError: (error) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (error instanceof ApiError && error.code === "SLOT_UNAVAILABLE") {
        setTime(undefined);
        options.refetch();
      }
    },
  });

  if (options.isPending) return <LoadingState />;
  if (options.isError) return <ErrorState error={options.error} onRetry={() => options.refetch()} />;

  const current = data!.current;
  const pickDay = (value: string) => {
    setDate(value);
    setTime(undefined);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <ScreenScroll testID="screening-visit-form" hasTopBar>
        <Title subtitle={`Skrining dengan dokter sekitar 1 jam di ${data!.location}. Pilih hari dan jam yang paling pas.`}>
          {current ? "Ubah jadwal skrining" : "Pilih jadwal skrining"}
        </Title>

        {current && (
          <Card testID="screening-visit-current" title="Jadwal saat ini">
            <Row label="Waktu" value={formatScheduleLong(current.startsAt)} />
            <Row label="Dokter" value={current.officer.name} />
          </Card>
        )}

        {!current && data!.doctors.length === 0 ? (
          <EmptyState
            testID="screening-visit-no-doctor"
            title="Belum ada dokter di Hub ini"
            message="Hubungi Admin Hub untuk menentukan jadwal skrining."
          />
        ) : (
          <>
            {!current && data!.doctors.length > 1 && (
              <>
                <SectionLabel>Dokter</SectionLabel>
                <View style={{ gap: 12 }}>
                  {data!.doctors.map((d) => (
                    <OptionRow
                      key={d.userId}
                      testID={`screening-doctor-${d.userId}`}
                      label={d.name}
                      selected={doctorUserId === d.userId}
                      onPress={() => {
                        setPickedDoctor(d.userId);
                        setTime(undefined);
                      }}
                    />
                  ))}
                </View>
              </>
            )}

            {doctorUserId && <Slots data={data!} day={day} time={time} onDay={pickDay} onTime={setTime} />}
          </>
        )}

        <InlineError error={submit.error} />
        {doctorUserId && day && (
          <View style={{ gap: 10 }}>
            <Button
              testID="screening-visit-submit"
              label={current ? "Pindahkan ke jadwal ini" : "Pesan jadwal skrining"}
              disabled={!time || options.isPlaceholderData}
              loading={submit.isPending}
              onPress={() => submit.mutate()}
            />
            <Text style={{ color: colors.secondaryLabel, fontSize: 13, textAlign: "center" }}>
              {time
                ? `${longDay.format(parseLocalDate(day.date))} pukul ${time}. Anda masih bisa mengubahnya nanti.`
                : "Pilih jam dulu untuk melanjutkan."}
            </Text>
          </View>
        )}
      </ScreenScroll>
    </View>
  );
}

function Slots({
  data,
  day,
  time,
  onDay,
  onTime,
}: {
  data: ScreeningVisitOptions;
  day: ScreeningVisitOptions["days"][number] | undefined;
  time: string | undefined;
  onDay: (date: string) => void;
  onTime: (time: string) => void;
}) {
  if (!day)
    return (
      <EmptyState
        testID="screening-visit-full"
        title="Semua jam sudah terisi"
        message="Belum ada jam kosong dalam dua minggu ke depan. Hubungi Admin Hub untuk jadwal lain."
      />
    );
  return (
    <>
      <SectionLabel>Hari</SectionLabel>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {data.days.map((d) => {
          const selected = d.date === day.date;
          const value = parseLocalDate(d.date);
          return (
            <Chip
              key={d.date}
              testID={`screening-day-${d.date}`}
              label={longDay.format(value)}
              selected={selected}
              onPress={() => onDay(d.date)}>
              <Text style={{ color: selected ? brand.onPrimary : colors.secondaryLabel, fontSize: 13, fontWeight: "600" }}>
                {weekday.format(value)}
              </Text>
              <Text style={{ color: selected ? brand.onPrimary : colors.label, fontSize: 17, fontWeight: "600" }}>
                {dayMonth.format(value)}
              </Text>
            </Chip>
          );
        })}
      </ScrollView>
      <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>
        {`Tenggat skrining ${formatDueDate(data.dueAt)}.`}
      </Text>

      <SectionLabel>Jam</SectionLabel>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {day.times.map((t) => (
          <Chip
            key={t}
            testID={`screening-time-${t.replace(":", "")}`}
            label={`Pukul ${t}`}
            selected={t === time}
            onPress={() => onTime(t)}>
            <Text
              style={{
                color: t === time ? brand.onPrimary : colors.label,
                fontSize: 17,
                fontWeight: "600",
                fontVariant: ["tabular-nums"],
              }}>
              {t}
            </Text>
          </Chip>
        ))}
      </View>
      <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>Jam yang sudah terisi tidak ditampilkan.</Text>
    </>
  );
}
