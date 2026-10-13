import type { MembershipView, ProfileView } from "@repo/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { Title } from "@/components/header";
import { MemberIdCard, RegistrationStatusPill, ScreeningCard } from "@/components/profile";
import { PressableScale } from "@/components/pressable-scale";
import { MySchedulesCard } from "@/components/schedule";
import { Refresh, ScreenScroll } from "@/components/screen";
import { ErrorState, LoadingState } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { isEligible } from "@/hooks/use-invoice";
import { useRegistration } from "@/hooks/use-registration";
import { firstName, formatDate, formatDueDate, formatLocalDate, formatRupiah } from "@/lib/format";
import {
  INVOICE_STATUS_LABEL,
  INVOICE_STATUS_TONE,
  MEMBERSHIP_STATUS_LABEL,
  MEMBERSHIP_STATUS_TONE,
  PERIOD_LABEL,
} from "@/lib/labels";
import { keys } from "@/lib/query";
import { Onboarding } from "@/screens/onboarding/onboarding";
import { brand, colors } from "@/theme/colors";

export function MemberHome() {
  const registration = useRegistration();
  const client = useQueryClient();
  const profile = registration.data;

  if (profile === undefined) {
    if (registration.error) return <ErrorState error={registration.error} onRetry={() => registration.refetch()} />;
    return <LoadingState />;
  }
  if (profile === null) return <Onboarding mode="complete-profile" />;

  return (
    <ScreenScroll
      testID="member-home"
      refreshControl={
        <Refresh
          refreshing={registration.isRefetching}
          onRefresh={() => {
            registration.refetch();
            client.invalidateQueries({ queryKey: keys.mySchedules });
          }}
        />
      }>
      <Title subtitle={profile.status === "TERVERIFIKASI" ? "Member ILCH" : "Calon Member ILCH"}>
        {`Halo, ${firstName(profile.fullName)}`}
      </Title>
      <StatusSection profile={profile} />
      {profile.membership && (
        <>
          <MembershipCard membership={profile.membership} />
          {!profile.membership.onboardingCompletedAt && <OnboardingCard />}
          <MySchedulesCard />
          {profile.membership.onboardingCompletedAt && (
            <OnboardingDoneCard completedAt={profile.membership.onboardingCompletedAt} />
          )}
        </>
      )}
      {profile.screening && (
        <ScreeningCard
          screening={profile.screening}
          audience="member"
          onFillHealthInfo={() => router.push("/health-info")}
        />
      )}
      {!profile.membership && isEligible(profile) && (
        <>
          <AgreementsCard profile={profile} />
          {profile.agreementsComplete && (
            <>
              <PassportDataCard profile={profile} />
              <PaymentCard profile={profile} />
            </>
          )}
        </>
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

function MembershipCard({ membership }: { membership: MembershipView }) {
  return (
    <Card testID="membership-card">
      <StatusPill
        label={MEMBERSHIP_STATUS_LABEL[membership.status]}
        tone={MEMBERSHIP_STATUS_TONE[membership.status]}
        testID="membership-status"
      />
      <View style={{ gap: 4 }}>
        <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>
          {`${membership.packageName} · ${PERIOD_LABEL[membership.period]}`}
        </Text>
        <Text testID="membership-validity" style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
          {`Berlaku ${formatLocalDate(membership.startDate)} – ${formatLocalDate(membership.endDate)}`}
        </Text>
      </View>
      {membership.coach ? (
        <Row label="Health Coach" value={membership.coach.name} testID="membership-coach" />
      ) : (
        <Text testID="membership-coach" style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
          Health Coach akan ditentukan Admin Hub.
        </Text>
      )}
      <Row label="Nomor Paspor Sehat" value={membership.passportNumber} testID="passport-number" />
    </Card>
  );
}

function OnboardingCard() {
  return (
    <Card testID="onboarding-card">
      <StatusPill label="Langkah berikutnya" tone="primary" />
      <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>Mulai onboarding</Text>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        Kenali Health Coach, jalur bantuan, tata tertib komunitas, cara mencatat di Paspor Sehat, dan jadwal Anda. ±3 menit.
      </Text>
      <Button testID="onboarding-open" label="Mulai" onPress={() => router.push("/member-onboarding")} />
    </Card>
  );
}

function OnboardingDoneCard({ completedAt }: { completedAt: string }) {
  return (
    <Card testID="onboarding-card">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <SymbolView
          name={{ ios: "checkmark.circle.fill", android: "check_circle", web: "check_circle" }}
          tintColor={brand.success}
          size={20}
        />
        <Text testID="onboarding-status" style={{ flex: 1, color: colors.label, fontSize: 15, fontWeight: "500" }}>
          {`Onboarding selesai · ${formatDate(completedAt)}`}
        </Text>
        <PressableScale
          testID="onboarding-review"
          accessibilityRole="button"
          accessibilityLabel="Baca lagi panduan onboarding"
          onPress={() => router.push("/member-onboarding")}>
          <Text style={{ color: brand.primary, fontSize: 15, fontWeight: "600" }}>Baca lagi</Text>
        </PressableScale>
      </View>
    </Card>
  );
}

function AgreementsCard({ profile }: { profile: ProfileView }) {
  if (profile.agreementsComplete) {
    const latest = profile.agreements.map((a) => a.decidedAt).sort().at(-1);
    return (
      <Card testID="agreements-card">
        <StatusPill label="Persetujuan lengkap" tone="success" testID="agreements-status" />
        <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>
          Ketentuan sudah Anda setujui
        </Text>
        <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
          Disetujui {formatDate(latest)}.
        </Text>
      </Card>
    );
  }
  return (
    <Card testID="agreements-card">
      <StatusPill label="Langkah berikutnya" tone="primary" />
      <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>
        Ketentuan & persetujuan
      </Text>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        Baca hak dan kewajiban member, lalu setujui privasi data dan keikutsertaan program sebelum memilih paket.
      </Text>
      <Button testID="agreements-open" label="Baca dan setujui" onPress={() => router.push("/agreements")} />
    </Card>
  );
}

function PassportDataCard({ profile }: { profile: ProfileView }) {
  if (profile.passportDataComplete) {
    return (
      <Card testID="passport-data-card">
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <StatusPill label="Data diri lengkap" tone="success" testID="passport-data-status" />
          <PressableScale
            testID="passport-data-edit"
            accessibilityRole="button"
            accessibilityLabel="Ubah data diri dan kontak darurat"
            onPress={() => router.push("/passport-data")}>
            <Text style={{ color: brand.primary, fontSize: 15, fontWeight: "600" }}>Ubah</Text>
          </PressableScale>
        </View>
        <Text style={{ color: colors.label, fontSize: 17, fontWeight: "600" }}>Data diri & kontak darurat</Text>
        {profile.emergencyContact && (
          <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
            {`Kontak darurat: ${profile.emergencyContact.name} (${profile.emergencyContact.relationship})`}
          </Text>
        )}
      </Card>
    );
  }
  return (
    <Card testID="passport-data-card">
      <StatusPill label="Langkah berikutnya" tone="primary" />
      <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>
        Data diri & kontak darurat
      </Text>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        Lengkapi alamat, preferensi komunikasi, dan kontak darurat untuk Paspor Sehat Anda.
      </Text>
      <Button testID="passport-data-open" label="Lengkapi data" onPress={() => router.push("/passport-data")} />
    </Card>
  );
}

function PaymentCard({ profile }: { profile: ProfileView }) {
  const invoice = profile.invoice;
  if (!invoice || invoice.status === "DIBATALKAN") {
    if (!profile.passportDataComplete) {
      return (
        <Card testID="payment-card">
          <StatusPill label="Belum dapat dilanjutkan" />
          <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>Pilih paket & bayar</Text>
          <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
            Lengkapi data diri terlebih dahulu.
          </Text>
        </Card>
      );
    }
    return (
      <Card testID="payment-card">
        <StatusPill label="Langkah berikutnya" tone="primary" />
        <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>Pilih paket & bayar</Text>
        <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
          Pilih paket dan periode, lalu transfer sesuai tagihan dan unggah bukti pembayaran.
        </Text>
        <Button testID="payment-choose-package" label="Pilih paket" onPress={() => router.push("/packages")} />
      </Card>
    );
  }

  const heading = `${invoice.packageName} · ${PERIOD_LABEL[invoice.period]}`;
  switch (invoice.status) {
    case "MENUNGGU_PEMBAYARAN": {
      const rejected = invoice.proofs[0]?.status === "DITOLAK";
      return (
        <Card testID="payment-card">
          <StatusPill
            label={rejected ? "Bukti ditolak" : INVOICE_STATUS_LABEL[invoice.status]}
            tone={rejected ? "danger" : INVOICE_STATUS_TONE[invoice.status]}
            testID="payment-status"
          />
          <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>{heading}</Text>
          <Text style={{ color: colors.label, fontSize: 30, fontWeight: "600", fontVariant: ["tabular-nums"] }}>
            {formatRupiah(invoice.total)}
          </Text>
          <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
            {rejected
              ? "Bukti pembayaran sebelumnya ditolak admin Hub. Unggah ulang bukti yang sesuai."
              : "Transfer sesuai total tagihan, lalu unggah bukti transfer."}
          </Text>
          <Button testID="payment-open-invoice" label="Bayar & unggah bukti" onPress={() => router.push("/invoice")} />
        </Card>
      );
    }
    case "MENUNGGU_VERIFIKASI":
      return (
        <Card testID="payment-card">
          <StatusPill label={INVOICE_STATUS_LABEL[invoice.status]} tone={INVOICE_STATUS_TONE[invoice.status]} testID="payment-status" />
          <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>
            Bukti pembayaran sedang diperiksa
          </Text>
          <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
            {`${heading}. Admin Hub memeriksa maks. 1 hari kerja, tenggat ${formatDueDate(invoice.verificationDueAt)}.`}
          </Text>
          <Button testID="payment-open-invoice" label="Lihat tagihan" variant="secondary" onPress={() => router.push("/invoice")} />
        </Card>
      );
    case "LUNAS":
      return (
        <Card testID="payment-card">
          <StatusPill label="Pembayaran lunas" tone="success" testID="payment-status" />
          <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>{heading}</Text>
          <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
            Pembayaran diterima. Membership Anda sudah aktif.
          </Text>
          <Button testID="payment-open-invoice" label="Lihat tagihan" variant="secondary" onPress={() => router.push("/invoice")} />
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
