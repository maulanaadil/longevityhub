import type { ScheduleType, ScheduleView, UpdateScheduleRequest } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";

import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { Detail } from "@/components/profile";
import { ScheduleDatePicker } from "@/components/schedule";
import { ScreenScroll } from "@/components/screen";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { useCachedSchedule, useScheduleCache } from "@/hooks/schedules/use-schedules";
import { formatDueDate, formatScheduleShort, formatTime } from "@/lib/format";
import { SCHEDULE_STATUS_LABEL, SCHEDULE_STATUS_TONE, SCHEDULE_TYPE_LABEL } from "@/lib/labels";
import { useRole } from "@/lib/session";
import { colors } from "@/theme/colors";
import { api } from "@/services";

const NEXT_TYPE: Partial<Record<ScheduleType, ScheduleType>> = {
  BASELINE: "MONITORING_MINGGU_6",
  MONITORING_MINGGU_6: "MONITORING_MINGGU_12",
};

const endOf = (schedule: ScheduleView) =>
  new Date(new Date(schedule.startsAt).getTime() + schedule.durationMinutes * 60_000);

type Props = { scheduleId: string; newSchedulePath: "/new-schedule" | "/member-new-schedule" };

export function ScheduleDetail({ scheduleId, newSchedulePath }: Props) {
  const detail = useCachedSchedule(scheduleId);
  const cache = useScheduleCache();
  const [newStart, setNewStart] = useState<Date | null>(null);
  const { isCoach } = useRole();

  const update = useMutation({
    mutationFn: (body: UpdateScheduleRequest) => api.member.v1.schedules.update(scheduleId, body),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache.update(view);
      setNewStart(null);
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const schedule = detail.data;

  const confirmDone = (s: ScheduleView) =>
    Alert.alert("Tandai selesai?", `${SCHEDULE_TYPE_LABEL[s.type]} ${s.fullName}, ${formatScheduleShort(s.startsAt)}.`, [
      { text: "Batal", style: "cancel" },
      { text: "Ya, selesai", onPress: () => update.mutate({ status: "SELESAI" }) },
    ]);

  const confirmCancel = () =>
    Alert.alert("Batalkan jadwal?", "Member perlu dijadwalkan ulang bila jadwal ini masih dibutuhkan.", [
      { text: "Kembali", style: "cancel" },
      { text: "Batalkan jadwal", style: "destructive", onPress: () => update.mutate({ status: "DIBATALKAN" }) },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      {!schedule ? (
        detail.error ? (
          <ErrorState error={detail.error} onRetry={() => detail.refetch()} />
        ) : (
          <LoadingState />
        )
      ) : (
        <ScreenScroll testID="schedule-detail" hasTopBar>
          <View style={{ gap: 12 }}>
            <Title subtitle={SCHEDULE_TYPE_LABEL[schedule.type]}>{schedule.fullName}</Title>
            <StatusPill
              label={SCHEDULE_STATUS_LABEL[schedule.status]}
              tone={SCHEDULE_STATUS_TONE[schedule.status]}
              testID="schedule-status"
            />
          </View>

          <Card title="Jadwal">
            <Row label="Tanggal" value={formatDueDate(schedule.startsAt)} testID="schedule-date" />
            <Row label="Waktu" value={`${formatTime(schedule.startsAt)}–${formatTime(endOf(schedule))}`} />
            <Row label="Durasi" value={`${schedule.durationMinutes} menit`} />
            <Row label="Lokasi" value={schedule.location} />
            <Row label="Petugas" value={schedule.officer.name} />
            <Row label="Member ID" value={schedule.memberNumber} />
            {schedule.notes && <Detail label="Catatan" value={schedule.notes} />}
            {schedule.motivationNote && <Detail label="Catatan motivasi" value={schedule.motivationNote} />}
          </Card>

          {isCoach && schedule.type !== "SKRINING" && (
            <Button
              testID="schedule-baseline"
              label="Baseline Paspor Sehat"
              variant="secondary"
              onPress={() => router.push(`/baseline/${schedule.profileId}`)}
            />
          )}

          {schedule.status === "TERJADWAL" && (
            <View style={{ gap: 12 }}>
              <InlineError error={update.error} />
              {newStart ? (
                <Card title="Waktu baru">
                  <ScheduleDatePicker testID="schedule-reschedule" value={newStart} onChange={setNewStart} />
                  <Button
                    testID="schedule-reschedule-save"
                    label="Simpan waktu baru"
                    loading={update.isPending}
                    onPress={() => update.mutate({ startsAt: newStart.toISOString() })}
                  />
                  <Button label="Batal" variant="outline" disabled={update.isPending} onPress={() => setNewStart(null)} />
                </Card>
              ) : (
                <>
                  <Button
                    testID="schedule-done"
                    label="Tandai selesai"
                    loading={update.isPending}
                    onPress={() => confirmDone(schedule)}
                  />
                  <Button
                    testID="schedule-reschedule"
                    label="Ubah waktu"
                    variant="secondary"
                    disabled={update.isPending}
                    onPress={() => setNewStart(new Date(schedule.startsAt))}
                  />
                  <Button
                    testID="schedule-cancel"
                    label="Batalkan jadwal"
                    variant="outline"
                    disabled={update.isPending}
                    onPress={confirmCancel}
                  />
                </>
              )}
            </View>
          )}

          {schedule.status !== "DIBATALKAN" && (
            <Button
              testID="schedule-next"
              label="Buat jadwal berikutnya"
              variant="secondary"
              disabled={update.isPending}
              onPress={() =>
                router.push({
                  pathname: newSchedulePath,
                  params: {
                    profileId: schedule.profileId,
                    fullName: schedule.fullName,
                    type: NEXT_TYPE[schedule.type] ?? "KONSULTASI",
                  },
                })
              }
            />
          )}
        </ScreenScroll>
      )}
    </View>
  );
}
