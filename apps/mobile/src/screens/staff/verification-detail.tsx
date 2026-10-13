import type { ProfileView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Alert, Text, View } from "react-native";
import Animated, { Easing, FadeInDown } from "react-native-reanimated";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { AgreementsSummary, Detail, ProfileSummary, RegistrationStatusPill, ScreeningCard } from "@/components/profile";
import { Refresh, ScreenScroll } from "@/components/screen";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { useRegistrationDetail, useVerificationCache } from "@/hooks/use-verification";
import { api } from "@/lib/api";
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
              {profile.screening && <ScreeningCard screening={profile.screening} audience="staff" />}
              {profile.screening?.eligibility && <AgreementsSummary profile={profile} />}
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
