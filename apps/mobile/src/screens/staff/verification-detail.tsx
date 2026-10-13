import type { MembershipView, ProfileView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Alert, Text, View } from "react-native";
import Animated, { Easing, FadeInDown } from "react-native-reanimated";

import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import {
  AgreementsSummary,
  Detail,
  PassportDataSummary,
  ProfileSummary,
  RegistrationStatusPill,
  ScreeningCard,
} from "@/components/profile";
import { ScheduleLines } from "@/components/schedule";
import { Refresh, ScreenScroll } from "@/components/screen";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { useScheduleCache, useScheduleQueue } from "@/hooks/use-schedules";
import { useRegistrationDetail, useVerificationCache } from "@/hooks/use-verification";
import { api } from "@/lib/api";
import { formatDate, formatDateTime, formatLocalDate } from "@/lib/format";
import { MEMBERSHIP_STATUS_LABEL, MEMBERSHIP_STATUS_TONE, PERIOD_LABEL } from "@/lib/labels";
import { useRole } from "@/lib/session";
import { brand, colors } from "@/theme/colors";

const RESULT_ENTER = FadeInDown.duration(320).easing(Easing.bezier(0.23, 1, 0.32, 1));

export function VerificationDetail({ profileId }: { profileId: string }) {
  const detail = useRegistrationDetail(profileId);
  const cache = useVerificationCache();
  const { isHubAdmin } = useRole();

  const verify = useMutation({
    mutationFn: () => api.post<ProfileView>(`/v1/registrations/${profileId}/verify`),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache(view);
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const confirmVerify = () =>
    Alert.alert(
      "Verifikasi pendaftaran?",
      "Member ID akan diterbitkan dan skrining awal dibuka untuk dokter (maks. 2 hari kerja).",
      [
        { text: "Batal", style: "cancel" },
        { text: "Ya, verifikasi", onPress: () => verify.mutate() },
      ],
    );

  const profile = detail.data;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      {!profile ? (
        detail.error ? (
          <ErrorState error={detail.error} onRetry={() => detail.refetch()} />
        ) : (
          <LoadingState />
        )
      ) : (
        <ScreenScroll
          testID="registration-detail"
          hasTopBar
          refreshControl={<Refresh refreshing={detail.isRefetching} onRefresh={() => detail.refetch()} />}>
          <View style={{ gap: 12 }}>
            <Title>{profile.fullName}</Title>
            <RegistrationStatusPill profile={profile} testID="registration-status" />
          </View>

          {profile.status === "TERVERIFIKASI" && (
            <Animated.View entering={RESULT_ENTER} style={{ gap: 20 }}>
              <Card style={{ backgroundColor: brand.successTint, borderColor: brand.successTint }}>
                <Text style={{ color: brand.success, fontSize: 15, fontWeight: "600" }}>Pendaftaran terverifikasi</Text>
                <View style={{ gap: 4 }}>
                  <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>Member ID</Text>
                  <Text
                    testID="verified-member-number"
                    selectable
                    style={{ color: colors.label, fontSize: 26, fontWeight: "600", fontVariant: ["tabular-nums"] }}>
                    {profile.memberNumber}
                  </Text>
                </View>
              </Card>
              {profile.membership && (
                <>
                  <MembershipSummary membership={profile.membership} />
                  <CoachCard profileId={profileId} membership={profile.membership} canAssign={isHubAdmin} />
                  <SchedulesCard profileId={profileId} fullName={profile.fullName} canSchedule={isHubAdmin} />
                </>
              )}
              {profile.screening && <ScreeningCard screening={profile.screening} audience="staff" />}
              {profile.screening?.eligibility && <AgreementsSummary profile={profile} />}
              <PassportDataSummary profile={profile} />
            </Animated.View>
          )}

          {profile.status === "DITOLAK" && profile.rejectionReason && (
            <Card>
              <Detail label="Alasan penolakan" value={profile.rejectionReason} />
            </Card>
          )}

          <ProfileSummary profile={profile} />

          {profile.status === "MENUNGGU_VERIFIKASI" && isHubAdmin && (
            <View style={{ gap: 12 }}>
              <InlineError error={verify.error} />
              <Button testID="registration-verify" label="Verifikasi" loading={verify.isPending} onPress={confirmVerify} />
              <Button
                testID="registration-reject"
                label="Tolak"
                variant="outline"
                disabled={verify.isPending}
                onPress={() => router.push({ pathname: "/reject/[profileId]", params: { profileId } })}
              />
              <Text style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18 }}>
                Pastikan nama, tanggal lahir, dan nomor telepon sesuai dengan identitas Calon Member.
              </Text>
            </View>
          )}
        </ScreenScroll>
      )}
    </View>
  );
}

function MembershipSummary({ membership }: { membership: MembershipView }) {
  return (
    <Card title="Membership & Paspor Sehat" footer="Cetak Paspor Sehat dari dashboard admin." testID="membership-summary">
      <StatusPill
        label={MEMBERSHIP_STATUS_LABEL[membership.status]}
        tone={MEMBERSHIP_STATUS_TONE[membership.status]}
        testID="membership-status"
      />
      <Row label="Paket" value={membership.packageName} />
      <Row label="Periode" value={PERIOD_LABEL[membership.period]} />
      <Row label="Mulai" value={formatLocalDate(membership.startDate)} />
      <Row label="Berakhir" value={formatLocalDate(membership.endDate)} />
      <Row label="Nomor Paspor Sehat" value={membership.passportNumber} testID="passport-number" />
      <Row label="Diterbitkan" value={formatDateTime(membership.issuedAt)} />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>Onboarding</Text>
        <StatusPill
          label={membership.onboardingCompletedAt ? `Selesai ${formatDate(membership.onboardingCompletedAt)}` : "Belum"}
          tone={membership.onboardingCompletedAt ? "success" : "neutral"}
          testID="onboarding-status"
        />
      </View>
    </Card>
  );
}

function CoachCard({
  profileId,
  membership,
  canAssign,
}: {
  profileId: string;
  membership: MembershipView;
  canAssign: boolean;
}) {
  return (
    <Card title="Health Coach" testID="coach-card">
      <Text testID="coach-name" style={{ color: membership.coach ? colors.label : colors.secondaryLabel, fontSize: 17 }}>
        {membership.coach?.name ?? "Belum ditentukan"}
      </Text>
      {canAssign && (
        <Button
          testID="coach-open"
          label={membership.coach ? "Ganti Health Coach" : "Pilih Health Coach"}
          variant={membership.coach ? "secondary" : "primary"}
          onPress={() => router.push({ pathname: "/coach/[profileId]", params: { profileId } })}
        />
      )}
    </Card>
  );
}

function SchedulesCard({ profileId, fullName, canSchedule }: { profileId: string; fullName: string; canSchedule: boolean }) {
  const schedules = useScheduleQueue("TERJADWAL", profileId);
  const cache = useScheduleCache();
  const items = schedules.data;
  return (
    <Card title="Jadwal" testID="schedules-card">
      {items?.length ? (
        <ScheduleLines
          schedules={items}
          onPress={(schedule) => {
            cache.seed(schedule);
            router.push({ pathname: "/member-schedule/[scheduleId]", params: { scheduleId: schedule.scheduleId } });
          }}
        />
      ) : schedules.error ? (
        <InlineError error={schedules.error} />
      ) : items ? (
        <Text testID="schedules-empty" style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
          Belum ada jadwal mendatang. Baseline maks. 3 hari kerja setelah membership aktif.
        </Text>
      ) : null}
      {canSchedule && (
        <Button
          testID="schedule-create"
          label="Buat jadwal"
          variant={items?.length ? "secondary" : "primary"}
          onPress={() => router.push({ pathname: "/member-new-schedule", params: { profileId, fullName } })}
        />
      )}
    </Card>
  );
}
