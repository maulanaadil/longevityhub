import type { ProfileView } from "@repo/contracts";
import { router } from "expo-router";
import { Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Title } from "@/components/header";
import { MemberIdCard, RegistrationStatusPill, ScreeningCard } from "@/components/profile";
import { Refresh, ScreenScroll } from "@/components/screen";
import { ErrorState, LoadingState } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { isEligible } from "@/hooks/use-invoice";
import { useRegistration } from "@/hooks/use-registration";
import { firstName, formatDate, formatDueDate, formatRupiah } from "@/lib/format";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, PERIOD_LABEL } from "@/lib/labels";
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
      {isEligible(profile) && <AgreementsCard profile={profile} />}
      {isEligible(profile) && profile.agreementsComplete && <PaymentCard profile={profile} />}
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

function PaymentCard({ profile }: { profile: ProfileView }) {
  const invoice = profile.invoice;
  if (!invoice || invoice.status === "DIBATALKAN") {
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
            Admin Hub akan mengaktifkan membership Anda.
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
