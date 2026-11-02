import type { MembershipView } from "@repo/contracts";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import { HeaderProfile } from "@/components/avatar";
import { BrandHeader, BrandScreen, SummaryCard } from "@/components/brand-header";
import { ListRow, ListSection, type Symbol } from "@/components/list";
import { MemberIdCard } from "@/components/profile";
import { AboutRow, SignOutButton } from "@/components/sign-out";
import { useRegistration } from "@/hooks/registration/use-registration";
import { formatLocalDate } from "@/lib/format";
import { COMMUNICATION_PREFERENCE_LABEL, PERIOD_LABEL, SEX_LABEL, STATUS_LABEL } from "@/lib/labels";
import { useSession } from "@/lib/session";
import { brand, colors } from "@/theme/colors";

export function MemberAccount() {
  const user = useSession((s) => s.user);
  const registration = useRegistration();
  const profile = registration.data;
  const membership = profile?.membership;
  const contact = profile?.emergencyContact;

  return (
    <BrandScreen
      testID="member-account"
      refreshing={registration.isRefetching}
      onRefresh={() => registration.refetch()}
      header={
        <BrandHeader right={<SignOutButton />}>
          <HeaderProfile name={profile?.fullName ?? user?.email ?? "Member"} caption={user?.email ?? user?.phone} />
        </BrandHeader>
      }
      floating={
        profile?.status === "TERVERIFIKASI" ? (
          <MemberIdCard profile={profile} />
        ) : (
          <SummaryCard
            testID="account-summary"
            items={[
              {
                icon: { ios: "hourglass", android: "hourglass_empty", web: "hourglass_empty" },
                label: "Pendaftaran",
                value: profile ? STATUS_LABEL[profile.status] : "Belum lengkap",
                testID: "account-status",
              },
              {
                icon: { ios: "building.2", android: "apartment", web: "apartment" },
                label: "Hub",
                value: profile?.hubName ?? "–",
              },
            ]}
          />
        )
      }>
      {membership && <MembershipStats membership={membership} />}

      <ListSection title="Data pribadi">
        <ListRow label="Telepon" value={profile?.phone ?? user?.phone} />
        <ListRow label="Email" value={user?.email} />
        {profile && <ListRow label="Tanggal lahir" value={formatLocalDate(profile.birthDate)} />}
        {profile && <ListRow label="Jenis kelamin" value={SEX_LABEL[profile.sex]} />}
        {profile && <ListRow label="Hub" value={profile.hubName} />}
      </ListSection>

      {profile?.status === "TERVERIFIKASI" && (
        <ListSection
          title="Paspor Sehat & kontak darurat"
          footer="Dicetak di Paspor Sehat dan hanya dipakai untuk menghubungi Anda atau keluarga saat darurat.">
          <ListRow label="Alamat" value={profile.address} multiline />
          <ListRow
            label="Preferensi komunikasi"
            value={profile.communicationPreference && COMMUNICATION_PREFERENCE_LABEL[profile.communicationPreference]}
          />
          <ListRow label="Kontak darurat" value={contact && `${contact.name} (${contact.relationship})`} />
          <ListRow label="Nomor HP darurat" value={contact?.phone} />
          <ListRow
            testID="account-passport-data-edit"
            label={profile.passportDataComplete ? "Ubah data diri" : "Lengkapi data diri"}
            subtitle="Alamat, preferensi komunikasi, kontak darurat"
            icon={{ ios: "pencil", android: "edit", web: "edit" }}
            onPress={() => router.push("/account/passport-data")}
          />
        </ListSection>
      )}

      <ListSection title="Lainnya">
        {membership && (
          <ListRow
            testID="account-passport-number"
            label="Paspor Sehat"
            subtitle={membership.passportNumber}
            icon={{ ios: "book.closed.fill", android: "menu_book", web: "menu_book" }}
          />
        )}
        {membership && (
          <ListRow
            label="Panduan onboarding"
            subtitle="Health Coach, jalur bantuan, dan tata tertib"
            icon={{ ios: "lightbulb.fill", android: "lightbulb", web: "lightbulb" }}
            onPress={() => router.push("/member-onboarding")}
          />
        )}
        <AboutRow />
      </ListSection>
    </BrandScreen>
  );
}

function MembershipStats({ membership }: { membership: MembershipView }) {
  const stats: { icon: Symbol; value: string; label: string }[] = [
    {
      icon: { ios: "sparkles", android: "auto_awesome", web: "auto_awesome" },
      value: membership.packageName,
      label: PERIOD_LABEL[membership.period],
    },
    {
      icon: { ios: "calendar", android: "event", web: "event" },
      value: formatLocalDate(membership.endDate),
      label: "Berlaku hingga",
    },
    {
      icon: { ios: "figure.walk", android: "directions_walk", web: "directions_walk" },
      value: membership.coach?.name ?? "Belum ada",
      label: "Health Coach",
    },
  ];
  return (
    <View testID="membership-stats" style={{ flexDirection: "row", paddingVertical: 4 }}>
      {stats.map((stat) => (
        <View key={stat.label} style={{ flex: 1, alignItems: "center", gap: 6, paddingHorizontal: 4 }}>
          <SymbolView name={stat.icon} tintColor={brand.primary} size={24} />
          <Text
            numberOfLines={2}
            style={{ color: colors.label, fontSize: 15, fontWeight: "600", textAlign: "center", letterSpacing: -0.2 }}>
            {stat.value}
          </Text>
          <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>{stat.label}</Text>
        </View>
      ))}
    </View>
  );
}
