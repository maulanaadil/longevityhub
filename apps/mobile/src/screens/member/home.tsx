import type { ProfileView } from "@repo/contracts";
import { router } from "expo-router";
import { Text, View } from "react-native";

import { Card } from "@/components/card";
import { Title } from "@/components/header";
import { MemberIdCard, RegistrationStatusPill, ScreeningCard } from "@/components/profile";
import { Refresh, ScreenScroll } from "@/components/screen";
import { ErrorState, LoadingState } from "@/components/states";
import { useRegistration } from "@/hooks/use-registration";
import { firstName, formatDate } from "@/lib/format";
import { Onboarding } from "@/screens/onboarding/onboarding";
import { brand, colors } from "@/theme/colors";

export function MemberHome() {
  const registration = useRegistration();
  const profile = registration.data;

  if (profile === undefined) {
    if (registration.error) return <ErrorState error={registration.error} onRetry={() => registration.refetch()} />;
    return <LoadingState />;
  }
  if (profile === null) return <Onboarding mode="complete-profile" />;

  return (
    <ScreenScroll
      testID="member-home"
      refreshControl={<Refresh refreshing={registration.isRefetching} onRefresh={() => registration.refetch()} />}>
      <Title subtitle={profile.status === "TERVERIFIKASI" ? "Member ILCH" : "Calon Member ILCH"}>
        {`Halo, ${firstName(profile.fullName)}`}
      </Title>
      <StatusSection profile={profile} />
      {profile.screening && (
        <ScreeningCard
          screening={profile.screening}
          audience="member"
          onFillHealthInfo={() => router.push("/health-info")}
        />
      )}
    </ScreenScroll>
  );
}

function StatusSection({ profile }: { profile: ProfileView }) {
  switch (profile.status) {
    case "TERVERIFIKASI":
      return <MemberIdCard profile={profile} />;
    case "DITOLAK":
      return (
        <Card testID="registration-card">
          <RegistrationStatusPill profile={profile} testID="registration-status" />
          <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>
            Pendaftaran tidak dapat dilanjutkan
          </Text>
          {profile.rejectionReason && (
            <Text testID="rejection-reason" selectable style={{ color: colors.label, fontSize: 15, lineHeight: 21 }}>
              {profile.rejectionReason}
            </Text>
          )}
          <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
            Hubungi {profile.hubName ?? "Hub"} untuk informasi lebih lanjut.
          </Text>
        </Card>
      );
    case "MENUNGGU_VERIFIKASI":
      return (
        <Card testID="registration-card">
          <RegistrationStatusPill profile={profile} testID="registration-status" />
          <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>
            Menunggu verifikasi admin hub
          </Text>
          <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
            Admin {profile.hubName ?? "Hub"} akan memeriksa data Anda. Didaftarkan {formatDate(profile.createdAt)}.
          </Text>
          <View style={{ gap: 14, paddingTop: 4 }}>
            <NextStep index={1} active title="Verifikasi oleh admin Hub" />
            <NextStep index={2} title="Member ID diterbitkan" />
            <NextStep index={3} title="Skrining awal oleh dokter, maks. 2 hari kerja" />
          </View>
        </Card>
      );
  }
}

function NextStep({ index, title, active }: { index: number; title: string; active?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: 14,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: active ? brand.primary : colors.fill,
        }}>
        <Text style={{ color: active ? brand.onPrimary : colors.secondaryLabel, fontSize: 13, fontWeight: "600" }}>
          {index}
        </Text>
      </View>
      <Text style={{ flex: 1, color: active ? colors.label : colors.secondaryLabel, fontSize: 15 }}>{title}</Text>
    </View>
  );
}
