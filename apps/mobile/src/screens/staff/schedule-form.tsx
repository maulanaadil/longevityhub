import { ScheduleType } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Button } from "@/components/button";
import { Row, SectionLabel } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { OptionRow } from "@/components/option-row";
import { PressableScale } from "@/components/pressable-scale";
import { ScheduleDatePicker } from "@/components/schedule";
import { ScreenScroll } from "@/components/screen";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useCoaches, useDoctors } from "@/hooks/membership/use-coaches";
import { useScheduleCache, useScheduleQueue } from "@/hooks/schedules/use-schedules";
import { useRegistrationDetail } from "@/hooks/verification/use-verification";
import { formatScheduleShort } from "@/lib/format";
import { SCHEDULE_TYPE_OPTIONS } from "@/lib/labels";
import { useRole } from "@/lib/session";
import { brand, colors } from "@/theme/colors";
import { api } from "@/services";

const DURATIONS = [30, 60, 90];

const WEEKS_AFTER_BASELINE: Partial<Record<ScheduleType, number>> = {
  MONITORING_MINGGU_6: 6,
  MONITORING_MINGGU_12: 12,
};

const tomorrowAtNine = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(9, 0, 0, 0);
  return date;
};

const addWeeks = (iso: string, weeks: number) => {
  const date = new Date(iso);
  date.setDate(date.getDate() + weeks * 7);
  return date;
};

export const parseScheduleType = (value: string | undefined) => ScheduleType.safeParse(value).data;

type Props = { profileId: string; fullName?: string; initialType?: ScheduleType };

export function ScheduleForm({ profileId, fullName, initialType }: Props) {
  const { isHubAdmin, user } = useRole();
  const profile = useRegistrationDetail(profileId, isHubAdmin).data;
  const coaches = useCoaches(isHubAdmin ? profile?.hubId : undefined).data;
  const doctors = useDoctors(isHubAdmin ? profile?.hubId : undefined).data;
  const upcoming = useScheduleQueue("TERJADWAL", profileId).data;
  const done = useScheduleQueue("SELESAI", profileId).data;
  const cache = useScheduleCache();

  const [type, setType] = useState<ScheduleType>(initialType ?? "BASELINE");
  const [startsAt, setStartsAt] = useState(tomorrowAtNine);
  const [duration, setDuration] = useState(60);
  const [location, setLocation] = useState<string | null>(null);
  const [pickedOfficer, setPickedOfficer] = useState<string | null>();
  const [notes, setNotes] = useState("");
  const [attempted, setAttempted] = useState(false);

  const baseline = [...(done ?? []), ...(upcoming ?? [])].find((s) => s.type === "BASELINE");
  const weeks = WEEKS_AFTER_BASELINE[type];
  const suggested = baseline && weeks ? addWeeks(baseline.startsAt, weeks) : null;
  const locationValue = location ?? profile?.hubName ?? "";
  const screening = type === "SKRINING";
  const officer = screening
    ? (pickedOfficer ?? (doctors?.length === 1 ? doctors[0]!.userId : null))
    : pickedOfficer === undefined
      ? (profile?.membership?.coach?.userId ?? null)
      : pickedOfficer;
  const doctorError = attempted && screening && !officer ? "Pilih dokter yang melakukan skrining awal." : undefined;
  const locationError = attempted && locationValue.trim().length < 2 ? "Lokasi minimal 2 karakter." : undefined;
  const selfLabel = user?.name ? `Saya (${user.name})` : "Saya";

  const submit = useMutation({
    mutationFn: () =>
      api.member.v1.schedules.create({
        profileId,
        type,
        startsAt: startsAt.toISOString(),
        durationMinutes: duration,
        location: locationValue.trim(),
        officerUserId: officer ?? undefined,
        notes: notes.trim() || undefined,
      }),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache.update(view);
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const onSubmit = () => {
    setAttempted(true);
    if (locationValue.trim().length < 2 || (screening && !officer)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    submit.mutate();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <ScreenScroll testID="schedule-form" hasTopBar>
        <Title subtitle={fullName ?? profile?.fullName}>Buat jadwal</Title>

        <SectionLabel>Jenis jadwal</SectionLabel>
        <View style={{ gap: 12 }}>
          {SCHEDULE_TYPE_OPTIONS.map((option) => (
            <OptionRow
              key={option.value}
              testID={`schedule-type-${option.value}`}
              label={option.label}
              selected={type === option.value}
              onPress={() => {
                setType(option.value);
                setPickedOfficer(undefined);
              }}
            />
          ))}
        </View>
        {type === "BASELINE" && (
          <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 20 }}>
            Baseline dijadwalkan maks. 3 hari kerja setelah membership aktif.
          </Text>
        )}

        <SectionLabel>Tanggal & waktu</SectionLabel>
        <ScheduleDatePicker testID="schedule-starts-at" value={startsAt} onChange={setStartsAt} />
        {suggested && weeks ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <Text style={{ flex: 1, color: colors.secondaryLabel, fontSize: 15, lineHeight: 20 }}>
              {`Disarankan ${formatScheduleShort(suggested)}, ${weeks} minggu setelah baseline.`}
            </Text>
            {suggested > new Date() && (
              <PressableScale
                testID="schedule-use-suggestion"
                accessibilityRole="button"
                accessibilityLabel="Pakai tanggal yang disarankan"
                onPress={() => setStartsAt(suggested)}>
                <Text style={{ color: brand.primary, fontSize: 15, fontWeight: "600" }}>Pakai</Text>
              </PressableScale>
            )}
          </View>
        ) : null}

        <SectionLabel>Durasi</SectionLabel>
        <View style={{ gap: 12 }}>
          {DURATIONS.map((minutes) => (
            <OptionRow
              key={minutes}
              testID={`schedule-duration-${minutes}`}
              label={`${minutes} menit`}
              selected={duration === minutes}
              onPress={() => setDuration(minutes)}
            />
          ))}
        </View>

        <TextField
          testID="schedule-location"
          label="Lokasi"
          placeholder="Contoh: Hub Jakarta Selatan, ruang asesmen"
          maxLength={200}
          value={locationValue}
          onChangeText={setLocation}
          error={locationError}
        />

        {screening ? (
          <>
            <SectionLabel>Dokter pemeriksa</SectionLabel>
            {doctors?.length ? (
              <View style={{ gap: 12 }}>
                {doctors.map((doctor) => (
                  <OptionRow
                    key={doctor.userId}
                    testID={`schedule-doctor-${doctor.userId}`}
                    label={doctor.name}
                    description={doctor.email}
                    selected={officer === doctor.userId}
                    onPress={() => setPickedOfficer(doctor.userId)}
                  />
                ))}
              </View>
            ) : (
              <Text style={{ color: brand.warning, fontSize: 15, lineHeight: 20 }}>
                Belum ada akun dokter di Hub ini. Minta Super Admin IT menambahkan dokter sebelum menjadwalkan skrining.
              </Text>
            )}
            {doctorError && <Text style={{ color: brand.danger, fontSize: 13 }}>{doctorError}</Text>}
          </>
        ) : isHubAdmin && coaches && coaches.length > 0 ? (
          <>
            <SectionLabel>Petugas</SectionLabel>
            <View style={{ gap: 12 }}>
              {coaches.map((coach) => (
                <OptionRow
                  key={coach.userId}
                  testID={`schedule-officer-${coach.userId}`}
                  label={coach.name}
                  description={coach.userId === profile?.membership?.coach?.userId ? "Health Coach member ini" : coach.email}
                  selected={officer === coach.userId}
                  onPress={() => setPickedOfficer(coach.userId)}
                />
              ))}
              <OptionRow
                testID="schedule-officer-self"
                label={selfLabel}
                selected={officer === null}
                onPress={() => setPickedOfficer(null)}
              />
            </View>
          </>
        ) : (
          <Row label="Petugas" value={selfLabel} />
        )}

        <TextField
          testID="schedule-notes"
          label="Catatan (opsional)"
          placeholder="Contoh: datang puasa 10 jam"
          multiline
          maxLength={1000}
          value={notes}
          onChangeText={setNotes}
        />

        <InlineError error={submit.error} />
        <Button testID="schedule-submit" label="Simpan jadwal" loading={submit.isPending} onPress={onSubmit} />
      </ScreenScroll>
    </View>
  );
}
