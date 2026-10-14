import type { ProfileView } from "@repo/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/button";
import { Body, Card, Heading } from "@/components/card";
import { ProgressTrack, Title } from "@/components/header";
import { ListRow, ListSection } from "@/components/list";
import { MemberIdCard, RegistrationStatusPill, ScreeningCard, ScreeningResult } from "@/components/profile";
import { PressableScale } from "@/components/pressable-scale";
import { MySchedulesCard } from "@/components/schedule";
import { Refresh, ScreenScroll } from "@/components/screen";
import { ErrorState, LoadingState } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { isEligible } from "@/hooks/use-invoice";
import { useRegistration } from "@/hooks/use-registration";
import { firstName, formatDate, formatDueDate, formatRupiah } from "@/lib/format";
import { ELIGIBILITY_LABEL, INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, PERIOD_LABEL } from "@/lib/labels";
import { keys } from "@/lib/query";
import { Onboarding } from "@/screens/onboarding/onboarding";
import { brand, colors } from "@/theme/colors";

type Step = { key: "verification" | "screening" | "agreements" | "passportData" | "payment"; title: string; done: boolean; detail?: string | null };

const journey = (p: ProfileView): Step[] => [
  {
    key: "verification",
    title: "Verifikasi data oleh Admin Hub",
    done: p.status === "TERVERIFIKASI",
    detail: p.memberNumber && `Member ID ${p.memberNumber}`,
  },
  {
    key: "screening",
    title: "Skrining awal oleh dokter",
    done: p.screening?.status === "SELESAI",
    detail: p.screening?.eligibility && ELIGIBILITY_LABEL[p.screening.eligibility],
  },
  { key: "agreements", title: "Ketentuan & persetujuan", done: p.agreementsComplete },
  { key: "passportData", title: "Data diri & kontak darurat", done: p.passportDataComplete },
  { key: "payment", title: "Pilih paket & bayar", done: p.invoice?.status === "LUNAS" },
];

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
      <HomeHeader profile={profile} />
      {profile.status === "DITOLAK" ? (
        <RejectedCard profile={profile} />
      ) : profile.membership ? (
        <ActiveMember profile={profile} />
      ) : (
        <Journey profile={profile} />
      )}
      {profile.screening?.eligibility === "LAYAK_BERSYARAT" && <ScreeningResult screening={profile.screening} />}
    </ScreenScroll>
  );
}

function HomeHeader({ profile }: { profile: ProfileView }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
      <View style={{ flex: 1 }}>
        <Title subtitle={profile.status === "TERVERIFIKASI" ? "Member ILCH" : "Calon Member ILCH"}>
          {`Halo, ${firstName(profile.fullName)}`}
        </Title>
      </View>
      <PressableScale
        testID="home-profile"
        accessibilityRole="button"
        accessibilityLabel="Buka profil"
        onPress={() => router.navigate("/account")}>
        <Avatar name={profile.fullName} />
      </PressableScale>
    </View>
  );
}

function RejectedCard({ profile }: { profile: ProfileView }) {
  return (
    <Card testID="registration-card">
      <RegistrationStatusPill profile={profile} testID="registration-status" />
      <Heading>Pendaftaran tidak dapat dilanjutkan</Heading>
      {profile.rejectionReason && <Body testID="rejection-reason">{profile.rejectionReason}</Body>}
      <Body>Hubungi {profile.hubName ?? "Hub"} untuk informasi lebih lanjut.</Body>
    </Card>
  );
}

function Journey({ profile }: { profile: ProfileView }) {
  const steps = journey(profile);
  const current = steps.find((s) => !s.done);
  const blocked = profile.screening?.status === "SELESAI" && !isEligible(profile);
  return (
    <>
      {profile.status === "TERVERIFIKASI" && <MemberIdCard profile={profile} />}
      {blocked && profile.screening ? (
        <ScreeningResult screening={profile.screening} />
      ) : (
        <CurrentStep profile={profile} step={current?.key ?? "payment"} />
      )}
      <JourneyCard steps={steps} current={blocked ? undefined : current} />
    </>
  );
}

function CurrentStep({ profile, step }: { profile: ProfileView; step: Step["key"] }) {
  switch (step) {
    case "verification":
      return (
        <Card testID="registration-card">
          <RegistrationStatusPill profile={profile} testID="registration-status" />
          <Heading>Menunggu verifikasi Admin Hub</Heading>
          <Body>
            Admin {profile.hubName ?? "Hub"} akan memeriksa data Anda. Didaftarkan {formatDate(profile.createdAt)}.
          </Body>
        </Card>
      );
    case "screening":
      return profile.screening ? (
        <ScreeningCard screening={profile.screening} audience="member" onFillHealthInfo={() => router.push("/health-info")} />
      ) : null;
    case "agreements":
      return (
        <NextStepCard
          testID="agreements-card"
          title="Ketentuan & persetujuan"
          body="Baca hak dan kewajiban member, lalu setujui privasi data dan keikutsertaan program sebelum memilih paket."
          action={{ testID: "agreements-open", label: "Baca dan setujui", href: "/agreements" }}
        />
      );
    case "passportData":
      return (
        <NextStepCard
          testID="passport-data-card"
          title="Data diri & kontak darurat"
          body="Lengkapi alamat, preferensi komunikasi, dan kontak darurat untuk Paspor Sehat Anda."
          action={{ testID: "passport-data-open", label: "Lengkapi data", href: "/passport-data" }}
        />
      );
    case "payment":
      return <PaymentCard profile={profile} />;
  }
}

type Href = "/agreements" | "/passport-data" | "/packages" | "/invoice" | "/member-onboarding";

function NextStepCard({
  testID,
  title,
  body,
  action,
}: {
  testID: string;
  title: string;
  body: string;
  action: { testID: string; label: string; href: Href };
}) {
  return (
    <Card testID={testID}>
      <StatusPill label="Langkah berikutnya" tone="primary" />
      <Heading>{title}</Heading>
      <Body>{body}</Body>
      <Button testID={action.testID} label={action.label} onPress={() => router.push(action.href)} />
    </Card>
  );
}

function PaymentCard({ profile }: { profile: ProfileView }) {
  const invoice = profile.invoice;
  if (!invoice || invoice.status === "DIBATALKAN")
    return (
      <NextStepCard
        testID="payment-card"
        title="Pilih paket & bayar"
        body="Pilih paket dan periode, lalu transfer sesuai tagihan dan unggah bukti pembayaran."
        action={{ testID: "payment-choose-package", label: "Pilih paket", href: "/packages" }}
      />
    );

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
          <Body>{heading}</Body>
          <Text style={{ color: colors.label, fontSize: 30, fontWeight: "600", fontVariant: ["tabular-nums"] }}>
            {formatRupiah(invoice.total)}
          </Text>
          <Body>
            {rejected
              ? "Bukti pembayaran sebelumnya ditolak Admin Hub. Unggah ulang bukti yang sesuai."
              : "Transfer sesuai total tagihan, lalu unggah bukti transfer."}
          </Body>
          <Button testID="payment-open-invoice" label="Bayar & unggah bukti" onPress={() => router.push("/invoice")} />
        </Card>
      );
    }
    case "MENUNGGU_VERIFIKASI":
      return (
        <Card testID="payment-card">
          <StatusPill label={INVOICE_STATUS_LABEL[invoice.status]} tone={INVOICE_STATUS_TONE[invoice.status]} testID="payment-status" />
          <Heading>Bukti pembayaran sedang diperiksa</Heading>
          <Body>{`${heading}. Admin Hub memeriksa maks. 1 hari kerja, tenggat ${formatDueDate(invoice.verificationDueAt)}.`}</Body>
          <Button testID="payment-open-invoice" label="Lihat tagihan" variant="secondary" onPress={() => router.push("/invoice")} />
        </Card>
      );
    case "LUNAS":
      return (
        <Card testID="payment-card">
          <StatusPill label="Pembayaran lunas" tone="success" testID="payment-status" />
          <Heading>{heading}</Heading>
          <Body>Pembayaran diterima. Membership Anda sedang diaktifkan.</Body>
        </Card>
      );
  }
}

function JourneyCard({ steps, current }: { steps: Step[]; current: Step | undefined }) {
  const done = steps.filter((s) => s.done).length;
  return (
    <Card testID="journey-card">
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <Heading>Menuju member aktif</Heading>
        <Text testID="journey-progress" style={{ color: colors.secondaryLabel, fontSize: 15, fontVariant: ["tabular-nums"] }}>
          {`${done} dari ${steps.length}`}
        </Text>
      </View>
      <View style={{ flexDirection: "row" }}>
        <ProgressTrack progress={done / steps.length} />
      </View>
      <View style={{ gap: 14, paddingTop: 4 }}>
        {steps.map((step, i) => (
          <StepRow key={step.key} index={i + 1} step={step} active={step === current} />
        ))}
      </View>
    </Card>
  );
}

function StepRow({ index, step, active }: { index: number; step: Step; active: boolean }) {
  return (
    <View testID={`journey-step-${step.key}`} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      {step.done ? (
        <SymbolView
          name={{ ios: "checkmark.circle.fill", android: "check_circle", web: "check_circle" }}
          tintColor={brand.success}
          size={28}
        />
      ) : (
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 14,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: active ? brand.primary : colors.fill,
          }}>
          <Text style={{ color: active ? brand.onPrimary : colors.secondaryLabel, fontSize: 13, fontWeight: "600" }}>{index}</Text>
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={{
            color: step.done || active ? colors.label : colors.secondaryLabel,
            fontSize: 15,
            fontWeight: active ? "600" : "400",
          }}>
          {step.title}
        </Text>
        {step.detail ? <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>{step.detail}</Text> : null}
      </View>
    </View>
  );
}

function ActiveMember({ profile }: { profile: ProfileView }) {
  const membership = profile.membership!;
  const onboardedAt = membership.onboardingCompletedAt;
  return (
    <>
      <MemberIdCard profile={profile} />
      {!onboardedAt && (
        <NextStepCard
          testID="onboarding-card"
          title="Mulai onboarding"
          body="Kenali Health Coach, jalur bantuan, tata tertib komunitas, cara mencatat di Paspor Sehat, dan jadwal Anda. ±3 menit."
          action={{ testID: "onboarding-open", label: "Mulai", href: "/member-onboarding" }}
        />
      )}
      <MySchedulesCard />
      <ListSection title="Program Anda">
        <ListRow
          label="Health Coach"
          value={membership.coach?.name ?? "Ditentukan Admin Hub"}
          testID="membership-coach"
        />
        <ListRow label="Paspor Sehat" value={membership.passportNumber} testID="passport-number" />
        {onboardedAt && (
          <ListRow
            testID="onboarding-review"
            label="Panduan onboarding"
            value={`Selesai ${formatDate(onboardedAt)}`}
            onPress={() => router.push("/member-onboarding")}
          />
        )}
      </ListSection>
    </>
  );
}
