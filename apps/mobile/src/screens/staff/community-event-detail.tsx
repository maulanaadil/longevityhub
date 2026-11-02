import type { CommunityEventView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Alert, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { ListSection } from "@/components/list";
import { Detail } from "@/components/profile";
import { PressableScale } from "@/components/pressable-scale";
import { Refresh, ScreenScroll } from "@/components/screen";
import { EmptyState, ErrorState, InlineError, LoadingState } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { cancelCommunityEvent, removeParticipant, useCommunityCache, useCommunityEvent } from "@/hooks/use-community";
import { formatDueDate, formatTime } from "@/lib/format";
import { SCHEDULE_STATUS_LABEL, SCHEDULE_STATUS_TONE } from "@/lib/labels";
import { useRole } from "@/lib/session";
import { brand, colors } from "@/theme/colors";

import { timeRange } from "./community-events";

const at = (e: CommunityEventView, minutes: number) => new Date(new Date(e.startsAt).getTime() + minutes * 60_000);

export function CommunityEventDetail({ eventId }: { eventId: string }) {
  const { isHubAdmin } = useRole();
  const detail = useCommunityEvent(eventId);
  const cache = useCommunityCache();
  const [now] = useState(Date.now);

  const onDone = (view: CommunityEventView) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    cache(view);
  };
  const onError = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  const cancel = useMutation({ mutationFn: () => cancelCommunityEvent(eventId), onSuccess: onDone, onError });
  const remove = useMutation({ mutationFn: (profileId: string) => removeParticipant(eventId, profileId), onSuccess: onDone, onError });

  const event = detail.data;
  if (!event)
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <TopBar onBack={() => router.back()} />
        {detail.error ? <ErrorState error={detail.error} onRetry={() => detail.refetch()} /> : <LoadingState />}
      </View>
    );

  const editable = event.status === "TERJADWAL" && new Date(event.startsAt).getTime() > now;
  const educationEnd = at(event, event.educationMinutes);

  const confirmRemove = (name: string, profileId: string) =>
    Alert.alert(`Keluarkan ${name}?`, "Member tidak lagi melihat sesi ini di aplikasi. Anda bisa menambahkannya lagi nanti.", [
      { text: "Batal", style: "cancel" },
      { text: "Keluarkan", style: "destructive", onPress: () => remove.mutate(profileId) },
    ]);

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

        <InlineError error={remove.error ?? cancel.error} />

        {event.participants.length ? (
          <ListSection title={`Peserta · ${event.participantCount}`}>
            {event.participants.map((p) => (
              <View
                key={p.profileId}
                testID={`community-participant-${p.profileId}`}
                style={{ minHeight: 56, paddingHorizontal: 16, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: colors.label, fontSize: 16, fontWeight: "500" }}>{p.fullName}</Text>
                  {p.memberNumber ? <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>{p.memberNumber}</Text> : null}
                </View>
                {editable && (
                  <PressableScale
                    testID={`community-remove-${p.profileId}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Keluarkan ${p.fullName}`}
                    disabled={remove.isPending}
                    onPress={() => confirmRemove(p.fullName, p.profileId)}
                    style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
                    <SymbolView
                      name={{ ios: "minus.circle.fill", android: "remove_circle", web: "remove_circle" }}
                      tintColor={brand.danger}
                      size={22}
                    />
                  </PressableScale>
                )}
              </View>
            ))}
          </ListSection>
        ) : (
          <EmptyState
            testID="community-participants-empty"
            title="Belum ada peserta"
            message={
              editable
                ? "Tambahkan member yang sudah memilih Health Coach. Mereka akan mendapat notifikasi."
                : "Tidak ada member yang terdaftar di sesi ini."
            }
          />
        )}

        {editable && (
          <View style={{ gap: 12 }}>
            <Button
              testID="community-add"
              label="Tambah peserta"
              onPress={() => router.push({ pathname: "/community-assign/[eventId]", params: { eventId } })}
            />
            {isHubAdmin && (
              <Button
                testID="community-cancel"
                label="Batalkan sesi"
                variant="outline"
                loading={cancel.isPending}
                onPress={confirmCancel}
              />
            )}
          </View>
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
