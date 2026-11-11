import { ATTENDANCE_LABEL, COMMUNITY_SESSION } from "@repo/contracts";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Card, Row } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { Refresh, ScreenScroll } from "@/components/screen";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { useMyCommunityEvents } from "@/hooks/community/use-community";
import { useMyHubTimezone } from "@/hooks/schedules/use-my-schedules";
import { hubClock } from "@/lib/format";
import { ATTENDANCE_TONE } from "@/lib/labels";
import { reachableUploadUrl } from "@/lib/upload";
import { colors } from "@/theme/colors";

const endOf = (startsAt: string, minutes: number) => new Date(new Date(startsAt).getTime() + minutes * 60_000);

export function MemberCommunityScreen() {
  const events = useMyCommunityEvents();
  const zone = useMyHubTimezone();
  const [now] = useState(() => Date.now());
  if (events.isError) return <ErrorState error={events.error} onRetry={() => events.refetch()} />;
  if (zone.isError) return <ErrorState error={zone.error} onRetry={() => zone.refetch()} />;
  if (events.isPending || zone.isPending) return <LoadingState />;
  const items = events.data;
  const clock = hubClock(zone.data);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <ScreenScroll
        testID="member-community"
        hasTopBar
        refreshControl={<Refresh refreshing={events.isRefetching} onRefresh={() => events.refetch()} />}>
        <Title
          subtitle={`Seminggu sekali di Hub, ${COMMUNITY_SESSION.durationMinutes / 60} jam: 1 jam edukasi, lalu 1 jam latihan bersama.`}>
          Sesi komunitas
        </Title>
        {items.length === 0 ? (
          <EmptyState
            testID="member-community-empty"
            icon={{ ios: "person.3", android: "groups", web: "groups" }}
            title="Belum ada sesi untuk Anda"
            message="Setelah program 12 minggu Anda dimulai, Anda otomatis terdaftar di sesi komunitas mingguan di Hub. Kami kirim pemberitahuan."
          />
        ) : (
          items.map((e) => {
            const end = endOf(e.startsAt, e.durationMinutes);
            const past = end.getTime() < now;
            const cancelled = e.status === "DIBATALKAN";
            const startsAt = new Date(e.startsAt);
            const educationEnd = endOf(e.startsAt, e.educationMinutes);
            return (
              <Card key={e.eventId} testID={`member-community-${e.eventId}`} style={{ opacity: past || cancelled ? 0.6 : 1 }}>
                {cancelled ? (
                  <StatusPill label="Dibatalkan" />
                ) : e.myAttendance ? (
                  <StatusPill
                    label={ATTENDANCE_LABEL[e.myAttendance]}
                    tone={ATTENDANCE_TONE[e.myAttendance]}
                    testID={`member-community-attendance-${e.eventId}`}
                  />
                ) : past ? (
                  <StatusPill label="Sudah lewat" />
                ) : null}
                {e.imageUrl ? (
                  <Image
                    testID={`member-community-image-${e.eventId}`}
                    source={{ uri: reachableUploadUrl(e.imageUrl) }}
                    contentFit="cover"
                    accessibilityLabel={`Gambar sesi komunitas: ${e.educationTopic}`}
                    style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: colors.fill }}
                  />
                ) : null}
                <Text style={{ color: colors.label, fontSize: 17, fontWeight: "600" }}>
                  {`${clock.dayLong(startsAt)} · ${clock.time(startsAt)}–${clock.time(end)} ${clock.label}`}
                </Text>
                <Row label="Tempat" value={e.location} />
                <Row label={`Edukasi · ${clock.time(startsAt)}`} value={e.educationTopic} />
                <Row label={`Latihan · ${clock.time(educationEnd)}`} value={e.exerciseFocus} />
                {e.notes ? <Text style={{ color: colors.secondaryLabel, fontSize: 14, lineHeight: 19 }}>{e.notes}</Text> : null}
              </Card>
            );
          })
        )}
      </ScreenScroll>
    </View>
  );
}
