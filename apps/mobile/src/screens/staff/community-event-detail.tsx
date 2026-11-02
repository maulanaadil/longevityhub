import { ATTENDANCE_LABEL, Attendance, type CommunityEventView } from "@repo/contracts";
import { ChoiceChips } from "@repo/ui/native";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Alert, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { ListSection } from "@/components/list";
import { Detail } from "@/components/profile";
import { Refresh, ScreenScroll } from "@/components/screen";
import { EmptyState, ErrorState, InlineError, LoadingState } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { useCommunityCache, useCommunityEvent } from "@/hooks/community/use-community";
import { formatDueDate, formatTime } from "@/lib/format";
import { ATTENDANCE_TONE, SCHEDULE_STATUS_LABEL, SCHEDULE_STATUS_TONE } from "@/lib/labels";
import { useRole } from "@/lib/session";
import { brand, colors, type } from "@/theme/colors";

import { timeRange } from "./community-events";
import { api } from "@/services";

const ATTENDANCE_OPTIONS = Attendance.options.map((value) => ({ value, label: ATTENDANCE_LABEL[value] }));

const at = (e: CommunityEventView, minutes: number) => new Date(new Date(e.startsAt).getTime() + minutes * 60_000);

type Window = "upcoming" | "open" | "locked";

const attendanceWindow = (e: CommunityEventView, now: number): Window =>
  now < new Date(e.startsAt).getTime() ? "upcoming" : now < new Date(e.attendanceLocksAt).getTime() ? "open" : "locked";

const summary = (participants: CommunityEventView["participants"]) => {
  const counted = Attendance.options
    .map((a) => ({ a, n: participants.filter((p) => p.attendance === a).length }))
    .filter(({ n }) => n > 0)
    .map(({ a, n }) => `${n} ${ATTENDANCE_LABEL[a].toLowerCase()}`);
  const pending = participants.filter((p) => !p.attendance).length;
  return [...counted, ...(pending ? [`${pending} belum dicatat`] : [])].join(" · ");
};

export function CommunityEventDetail({ eventId }: { eventId: string }) {
  const { isHubAdmin, isCoach } = useRole();
  const detail = useCommunityEvent(eventId);
  const cache = useCommunityCache();

  const onError = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  const cancel = useMutation({
    mutationFn: () => api.member.v1.community.cancel(eventId),
    onSuccess: (view: CommunityEventView) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache(view);
    },
    onError,
  });
  const mark = useMutation({
    mutationFn: (items: { profileId: string; attendance: Attendance }[]) => api.member.v1.community.recordAttendance(eventId, { items }),
    onSuccess: (view: CommunityEventView) => {
      Haptics.selectionAsync();
      cache(view);
    },
    onError,
  });

  const event = detail.data;
  if (!event)
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <TopBar onBack={() => router.back()} />
        {detail.error ? <ErrorState error={detail.error} onRetry={() => detail.refetch()} /> : <LoadingState />}
      </View>
    );

  const now = detail.dataUpdatedAt;
  const cancelled = event.status === "DIBATALKAN";
  const cancellable = event.status === "TERJADWAL" && new Date(event.startsAt).getTime() > now && (isHubAdmin || isCoach);
  const window = attendanceWindow(event, now);
  const canRecord = !cancelled && (window === "open" || (window === "locked" && isHubAdmin));
  const unmarked = event.participants.filter((p) => !p.attendance);
  const educationEnd = at(event, event.educationMinutes);

  const attendanceNote = cancelled
    ? "Sesi dibatalkan, kehadiran tidak dicatat."
    : window === "upcoming"
      ? `Kehadiran bisa dicatat mulai ${formatTime(event.startsAt)}, saat sesi dimulai.`
      : window === "open"
        ? "Tandai kehadiran setiap peserta. Bisa diubah sampai akhir hari ini."
        : isHubAdmin
          ? "Hari sesi sudah lewat. Sebagai Admin Hub, Anda masih bisa mengoreksi kehadiran."
          : "Kehadiran sudah dikunci. Minta Admin Hub bila perlu koreksi.";

  const confirmCancel = () =>
    Alert.alert(
      "Batalkan sesi?",
      event.participantCount
        ? `${event.participantCount} peserta tidak lagi melihat sesi ini. Sesi lain di seri ini tetap berjalan.`
        : "Sesi lain di seri ini tetap berjalan.",
      [
        { text: "Kembali", style: "cancel" },
        { text: "Batalkan sesi", style: "destructive", onPress: () => cancel.mutate() },
      ],
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <ScreenScroll
        testID="community-detail"
        hasTopBar
        refreshControl={<Refresh refreshing={detail.isRefetching} onRefresh={() => detail.refetch()} />}>
        <View style={{ gap: 12 }}>
          <Title subtitle={`${formatDueDate(event.startsAt)} · ${timeRange(event)}`}>{event.educationTopic}</Title>
          <StatusPill
            label={SCHEDULE_STATUS_LABEL[event.status]}
            tone={SCHEDULE_STATUS_TONE[event.status]}
            testID="community-status"
          />
        </View>

        <Card title="Agenda">
          <AgendaLine
            time={`${formatTime(event.startsAt)}–${formatTime(educationEnd)}`}
            title={`Edukasi · ${event.educationMinutes} menit`}
            detail={event.educationTopic}
          />
          <AgendaLine
            time={`${formatTime(educationEnd)}–${formatTime(at(event, event.durationMinutes))}`}
            title={`Latihan bersama · ${event.exerciseMinutes} menit`}
            detail={event.exerciseFocus}
          />
        </Card>

        <Card>
          <Row label="Lokasi" value={event.location} testID="community-location-value" />
          {event.notes && <Detail label="Catatan" value={event.notes} />}
        </Card>

        <InlineError error={mark.error ?? cancel.error} />

        {event.participants.length ? (
          <View style={{ gap: 12 }}>
            <View style={{ gap: 4 }}>
              <Text accessibilityRole="header" style={type.section}>
                {`Kehadiran · ${event.participantCount} peserta`}
              </Text>
              <Text testID="community-attendance-summary" style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 20 }}>
                {summary(event.participants)}
              </Text>
              <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 20 }}>{attendanceNote}</Text>
            </View>
            {canRecord && unmarked.length > 0 && (
              <Button
                testID="community-mark-rest-present"
                label={`Tandai ${unmarked.length} sisanya hadir`}
                variant="outline"
                loading={mark.isPending}
                onPress={() => mark.mutate(unmarked.map((p) => ({ profileId: p.profileId, attendance: "HADIR" })))}
              />
            )}
            <ListSection>
              {event.participants.map((p) => (
                <View
                  key={p.profileId}
                  testID={`community-participant-${p.profileId}`}
                  style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 10 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ color: colors.label, fontSize: 16, fontWeight: "500" }}>{p.fullName}</Text>
                      {p.memberNumber ? <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>{p.memberNumber}</Text> : null}
                    </View>
                    {!canRecord && (
                      <StatusPill
                        label={p.attendance ? ATTENDANCE_LABEL[p.attendance] : "Belum dicatat"}
                        tone={p.attendance ? ATTENDANCE_TONE[p.attendance] : "neutral"}
                      />
                    )}
                  </View>
                  {canRecord && (
                    <ChoiceChips
                      testID={`community-attendance-${p.profileId}`}
                      label={`Kehadiran ${p.fullName}`}
                      options={ATTENDANCE_OPTIONS}
                      value={p.attendance}
                      disabled={mark.isPending}
                      onChange={(attendance) => mark.mutate([{ profileId: p.profileId, attendance }])}
                    />
                  )}
                </View>
              ))}
            </ListSection>
          </View>
        ) : (
          <EmptyState
            testID="community-participants-empty"
            title="Belum ada peserta"
            message="Member dengan program 12 minggu yang sedang berjalan di Hub ini otomatis terdaftar di setiap sesi selama periode programnya."
          />
        )}

        {cancellable && (
          <Button testID="community-cancel" label="Batalkan sesi" variant="outline" loading={cancel.isPending} onPress={confirmCancel} />
        )}
      </ScreenScroll>
    </View>
  );
}

function AgendaLine({ time, title, detail }: { time: string; title: string; detail: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 14 }}>
      <Text style={{ width: 96, color: brand.primary, fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"] }}>{time}</Text>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.label, fontSize: 15, fontWeight: "600" }}>{title}</Text>
        <Text selectable style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 20 }}>
          {detail}
        </Text>
      </View>
    </View>
  );
}
