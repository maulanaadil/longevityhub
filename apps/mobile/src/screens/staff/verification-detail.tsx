import type { MembershipView, ProfileView, ScheduleType } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Alert, Text, View } from "react-native";
import Animated, { Easing, FadeInDown } from "react-native-reanimated";

import { Button } from "@/components/button";
import { Card, Row, SectionLabel } from "@/components/card";
import { OptionRow } from "@/components/option-row";
import { PressableScale } from "@/components/pressable-scale";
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
import { TextField } from "@/components/text-field";
import { useScheduleCache, useScheduleQueue } from "@/hooks/use-schedules";
import { useRegistrationDetail, useVerificationCache } from "@/hooks/use-verification";
import { api, reachableUploadUrl } from "@/lib/api";
import { ageFrom, formatDate, formatDateTime, formatLocalDate } from "@/lib/format";
import { MEMBERSHIP_STATUS_LABEL, MEMBERSHIP_STATUS_TONE, PERIOD_LABEL } from "@/lib/labels";
import { useRole } from "@/lib/session";
import { brand, colors } from "@/theme/colors";

const RESULT_ENTER = FadeInDown.duration(320).easing(Easing.bezier(0.23, 1, 0.32, 1));

export function VerificationDetail({ profileId }: { profileId: string }) {
  const detail = useRegistrationDetail(profileId);
  const cache = useVerificationCache();
  const { isHubAdmin } = useRole();

  const [motivationNote, setMotivationNote] = useState("");
  const [nik, setNik] = useState("");
  const [identityMatches, setIdentityMatches] = useState(false);
  const reviewDone = motivationNote.trim().length >= 10 && /^\d{16}$/.test(nik) && identityMatches;

  const verify = useMutation({
    mutationFn: () =>
      api.post<ProfileView>(`/v1/registrations/${profileId}/verify`, {
        motivationNote: motivationNote.trim(),
        nik,
        identityMatches,
      }),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache(view);
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const confirmVerify = () =>
    Alert.alert(
      "Verifikasi pendaftaran?",
      "Member ID akan diterbitkan dan skrining awal di Hub dibuka (maks. 2 hari kerja).",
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
              {profile.membership ? (
                <>
                  <MembershipSummary membership={profile.membership} />
                  <CoachCard profileId={profileId} membership={profile.membership} canAssign={isHubAdmin} />
                  <SchedulesCard profileId={profileId} fullName={profile.fullName} canSchedule={isHubAdmin} />
                </>
              ) : (
                profile.screening?.status === "MENUNGGU_SKRINING" && (
                  <SchedulesCard
                    profileId={profileId}
                    fullName={profile.fullName}
                    canSchedule={isHubAdmin}
                    type="SKRINING"
                  />
                )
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
          {profile.status === "MENUNGGU_VERIFIKASI" && profile.reappliedAt && (
            <Card title="Pengajuan ulang" testID="reapplied-card">
              <Row label="Diajukan ulang" value={formatDateTime(profile.reappliedAt)} />
              {profile.rejectionReason && <Detail label="Alasan penolakan sebelumnya" value={profile.rejectionReason} />}
            </Card>
          )}

          <ProfileSummary profile={profile} />
          <DocumentsCard profile={profile} />

          {profile.status === "MENUNGGU_VERIFIKASI" && isHubAdmin && (
            <View style={{ gap: 12 }}>
              {profile.documentsComplete && (
                <View style={{ gap: 20 }}>
                  <View style={{ gap: 12 }}>
                    <SectionLabel>1. Tinjau video motivasi</SectionLabel>
                    <TextField
                      testID="review-motivation"
                      label="Kenapa ingin bergabung?"
                      hint="Tonton video perkenalan, lalu tulis ringkasannya."
                      multiline
                      maxLength={1000}
                      value={motivationNote}
                      onChangeText={setMotivationNote}
                    />
                  </View>
                  <View style={{ gap: 12 }}>
                    <SectionLabel>2. Identifikasi KTP</SectionLabel>
                    <TextField
                      testID="review-nik"
                      label="NIK sesuai KTP"
                      placeholder="16 digit"
                      keyboardType="number-pad"
                      maxLength={16}
                      value={nik}
                      onChangeText={(value) => setNik(value.replace(/\D/g, ""))}
                    />
                    <OptionRow
                      testID="review-identity"
                      label="Nama dan tanggal lahir sesuai KTP"
                      description={`${profile.fullName} · ${formatLocalDate(profile.birthDate)} (${ageFrom(profile.birthDate)} th)`}
                      selected={identityMatches}
                      onPress={() => setIdentityMatches(!identityMatches)}
                    />
                  </View>
                </View>
              )}
              <InlineError error={verify.error} />
              <Button
                testID="registration-verify"
                label="Verifikasi"
                loading={verify.isPending}
                disabled={!profile.documentsComplete || !reviewDone}
                onPress={confirmVerify}
              />
              <Button
                testID="registration-reject"
                label="Tolak"
                variant="outline"
                disabled={verify.isPending}
                onPress={() => router.push({ pathname: "/reject/[profileId]", params: { profileId } })}
              />
              <Text style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18 }}>
                {profile.documentsComplete
                  ? "Tolak dengan alasan bila video atau KTP tidak sesuai."
                  : "Verifikasi dapat dilakukan setelah Calon Member mengunggah foto KTP dan video perkenalan."}
              </Text>
            </View>
          )}
        </ScreenScroll>
      )}
    </View>
  );
}

function DocumentsCard({ profile }: { profile: ProfileView }) {
  const ktp = profile.documents.find((d) => d.type === "KTP");
  const video = profile.documents.find((d) => d.type === "VIDEO_MOTIVASI");
  const letter = profile.documents.find((d) => d.type === "DOKUMEN_KESEHATAN");
  const open = (url: string) => WebBrowser.openBrowserAsync(reachableUploadUrl(url));
  return (
    <Card title="KTP & video perkenalan" testID="documents-card">
      {profile.nik && <Row label="NIK" value={profile.nik} testID="profile-nik" />}
      {profile.motivationNote && <Detail label="Catatan motivasi" value={profile.motivationNote} />}
      {ktp?.downloadUrl ? (
        <PressableScale accessibilityRole="imagebutton" accessibilityLabel="Buka foto KTP" onPress={() => open(ktp.downloadUrl!)}>
          <Image
            testID="ktp-image"
            source={{ uri: reachableUploadUrl(ktp.downloadUrl) }}
            contentFit="contain"
            transition={200}
            style={{ width: "100%", height: 220, borderRadius: 16, backgroundColor: colors.fill }}
          />
        </PressableScale>
      ) : (
        <Row label="Foto KTP" value="Belum diunggah" />
      )}
      {video?.downloadUrl ? (
        <Button testID="video-open" label="Putar video perkenalan" variant="secondary" onPress={() => open(video.downloadUrl!)} />
      ) : (
        <Row label="Video perkenalan" value="Belum diunggah" />
      )}
      {letter?.downloadUrl && (
        <Button testID="letter-open" label="Buka surat dokter" variant="secondary" onPress={() => open(letter.downloadUrl!)} />
      )}
    </Card>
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

function SchedulesCard({
  profileId,
  fullName,
  canSchedule,
  type,
}: {
  profileId: string;
  fullName: string;
  canSchedule: boolean;
  type?: ScheduleType;
}) {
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
          {type === "SKRINING"
            ? "Belum ada jadwal kedatangan. Member bisa memilihnya di aplikasi, atau Anda atur bersama dokter."
            : "Belum ada jadwal mendatang. Baseline maks. 3 hari kerja setelah membership aktif."}
        </Text>
      ) : null}
      {canSchedule && !(type === "SKRINING" && items?.length) && (
        <Button
          testID="schedule-create"
          label={type === "SKRINING" ? "Jadwalkan skrining di Hub" : "Buat jadwal"}
          variant={items?.length ? "secondary" : "primary"}
          onPress={() =>
            router.push({ pathname: "/member-new-schedule", params: { profileId, fullName, ...(type ? { type } : {}) } })
          }
        />
      )}
    </Card>
  );
}
