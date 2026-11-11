import type { ProfileView, ProgramStatus } from "@repo/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { Text, View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";

import { ActionGrid, type QuickAction } from "@/components/action-grid";
import { Avatar } from "@/components/avatar";
import { BrandHeader, BrandScreen, FloatingCard, HeaderName, ON_BRAND_PLACEHOLDER, SummaryCard } from "@/components/brand-header";
import { Button } from "@/components/button";
import { Body, Card, Heading } from "@/components/card";
import { ProgressTrack } from "@/components/header";
import { ListRow, ListSection, type Symbol } from "@/components/list";
import { NotificationBell } from "@/components/notification-bell";
import { RegistrationStatusPill, ScreeningCard, ScreeningResult } from "@/components/profile";
import { PressableScale } from "@/components/pressable-scale";
import { MySchedulesCard } from "@/components/schedule";
import { ErrorState, Skeleton } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { isEligible } from "@/hooks/invoices/use-invoice";
import { useRegistration } from "@/hooks/registration/use-registration";
import { formatDate, formatDateShort, formatDueDate, formatLocalDateShort, formatRupiah } from "@/lib/format";
import {
  ELIGIBILITY_LABEL,
  INVOICE_STATUS_LABEL,
  INVOICE_STATUS_TONE,
  PERIOD_LABEL,
  STATUS_LABEL,
} from "@/lib/labels";
import { useSettleEnter } from "@/lib/motion";
import { keys } from "@/lib/query";
import { Onboarding } from "@/screens/onboarding/onboarding";
import { brand, colors } from "@/theme/colors";

type Step = {
  key: "documents" | "verification" | "screening" | "agreements" | "program" | "coach" | "passportData" | "payment";
  title: string;
  done: boolean;
  detail?: string | null;
};

const APPROVED: ProgramStatus[] = ["PILIH_COACH", "MENUNGGU_JADWAL", "BERJALAN"];
const COACH_CHOSEN: ProgramStatus[] = ["MENUNGGU_JADWAL", "BERJALAN"];

const journey = (p: ProfileView): Step[] => [
  {
    key: "documents",
    title: "Foto KTP & video perkenalan",
    done: p.documentsComplete || p.status !== "MENUNGGU_VERIFIKASI",
  },
  {
    key: "verification",
    title: "Verifikasi data oleh Admin Hub",
    done: p.status === "TERVERIFIKASI",
    detail: p.memberNumber && `Member ID ${p.memberNumber}`,
  },
  {
    key: "screening",
    title: "Skrining awal di Hub",
    done: p.screening?.status === "SELESAI",
    detail: p.screening?.eligibility && ELIGIBILITY_LABEL[p.screening.eligibility],
  },
  { key: "agreements", title: "Ketentuan & persetujuan", done: p.agreementsComplete },
  { key: "program", title: "Program dari dokter", done: !!p.program && APPROVED.includes(p.program.status) },
  {
    key: "coach",
    title: "Pilih Health Coach",
    done: !!p.program && COACH_CHOSEN.includes(p.program.status),
    detail: p.program?.coach?.name,
  },
  { key: "passportData", title: "Data diri & kontak darurat", done: p.passportDataComplete },
  { key: "payment", title: "Pilih paket & bayar", done: p.invoice?.status === "LUNAS" },
];

export function MemberHome() {
  const registration = useRegistration();
  const client = useQueryClient();
  const profile = registration.data;

  if (profile === undefined) {
    if (registration.error) return <ErrorState error={registration.error} onRetry={() => registration.refetch()} />;
    return <HomeSkeleton />;
  }
  if (profile === null) return <Onboarding mode="complete-profile" />;

  const refresh = () => {
    registration.refetch();
    client.invalidateQueries({ queryKey: keys.mySchedules });
    client.invalidateQueries({ queryKey: keys.notifications });
  };

  return (
    <BrandScreen
      testID="member-home"
      refreshing={registration.isRefetching}
      onRefresh={refresh}
      header={
        <BrandHeader
          right={
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <NotificationBell onBrand />
              <PressableScale
                testID="home-profile"
                accessibilityRole="button"
                accessibilityLabel="Buka profil"
                onPress={() => router.navigate("/account")}
                style={{ borderRadius: 22, borderWidth: 2, borderColor: "rgba(255,255,255,0.7)" }}>
                <Avatar name={profile.fullName} size={40} />
              </PressableScale>
            </View>
          }>
          <HeaderName
            eyebrow={profile.status === "TERVERIFIKASI" ? "Selamat datang, Member ILCH" : "Selamat datang, Calon Member"}
            name={profile.fullName}
          />
        </BrandHeader>
      }
      floating={<HomeSummary profile={profile} />}>
      <HomeActions profile={profile} />
      {profile.status === "DITOLAK" ? (
        <RejectedCard profile={profile} />
      ) : profile.membership ? (
        <ActiveMember profile={profile} />
      ) : (
        <Journey profile={profile} />
      )}
      {profile.screening?.eligibility === "LAYAK_BERSYARAT" && <ScreeningResult screening={profile.screening} />}
    </BrandScreen>
  );
}

function HomeSkeleton() {
  return (
    <View testID="home-loading" accessible accessibilityLabel="Memuat beranda" style={{ flex: 1 }}>
      <BrandScreen
        header={
          <BrandHeader>
            <View style={{ gap: 10 }}>
              <Skeleton width={180} height={15} tint={ON_BRAND_PLACEHOLDER} />
              <Skeleton width={240} height={26} tint={ON_BRAND_PLACEHOLDER} />
            </View>
          </BrandHeader>
        }
        floating={
          <FloatingCard>
            <View style={{ flexDirection: "row", gap: 18 }}>
              <Skeleton width="45%" height={40} />
              <Skeleton width="45%" height={40} />
            </View>
          </FloatingCard>
        }>
        <Skeleton height={86} radius={20} />
        <Skeleton height={220} radius={20} />
      </BrandScreen>
    </View>
  );
}

const ICON = {
  id: { ios: "person.text.rectangle", android: "badge", web: "badge" },
  hub: { ios: "building.2", android: "apartment", web: "apartment" },
  status: { ios: "hourglass", android: "hourglass_empty", web: "hourglass_empty" },
  progress: { ios: "checklist", android: "checklist", web: "checklist" },
  package: { ios: "sparkles", android: "auto_awesome", web: "auto_awesome" },
  calendar: { ios: "calendar", android: "event", web: "event" },
} satisfies Record<string, Symbol>;

function HomeSummary({ profile }: { profile: ProfileView }) {
  const membership = profile.membership;
  if (membership)
    return (
      <SummaryCard
        testID="home-summary"
        items={[
          { icon: ICON.package, label: "Paket", value: membership.packageName, testID: "membership-package" },
          {
            icon: ICON.calendar,
            label: membership.status === "AKTIF" ? "Berlaku hingga" : "Berakhir pada",
            value: formatLocalDateShort(membership.endDate),
            testID: "membership-validity",
          },
        ]}
      />
    );
  if (profile.status === "TERVERIFIKASI") {
    const steps = journey(profile);
    return (
      <SummaryCard
        testID="home-summary"
        items={[
          { icon: ICON.id, label: "Member ID", value: profile.memberNumber ?? "–", testID: "member-number" },
          {
            icon: ICON.progress,
            label: "Langkah selesai",
            value: `${steps.filter((s) => s.done).length} dari ${steps.length}`,
          },
        ]}
      />
    );
  }
  return (
    <SummaryCard
      testID="home-summary"
      items={[
        { icon: ICON.status, label: "Pendaftaran", value: STATUS_LABEL[profile.status], testID: "registration-status" },
        { icon: ICON.hub, label: "Hub", value: profile.hubName ?? "–" },
      ]}
    />
  );
}

function HomeActions({ profile }: { profile: ProfileView }) {
  if (profile.status !== "TERVERIFIKASI") return null;
  const invoice = profile.invoice && profile.invoice.status !== "DIBATALKAN";
  const actions: QuickAction[] = [
    { key: "packages", label: "Paket", icon: { ios: "square.grid.2x2.fill", android: "grid_view", web: "grid_view" }, href: "/packages" },
    ...(invoice
      ? [{ key: "invoice", label: "Tagihan", icon: { ios: "doc.text.fill", android: "receipt_long", web: "receipt_long" }, href: "/invoice" } as const]
      : []),
    ...(profile.screening?.status === "MENUNGGU_SKRINING"
      ? [{ key: "health", label: "Info kesehatan", icon: { ios: "heart.text.square.fill", android: "monitor_heart", web: "monitor_heart" }, href: "/health-info" } as const]
      : []),
    ...(profile.membership
      ? [{ key: "guide", label: "Panduan", icon: { ios: "book.fill", android: "menu_book", web: "menu_book" }, href: "/member-onboarding" } as const]
      : []),
    { key: "data", label: "Data diri", icon: { ios: "person.crop.rectangle.fill", android: "contact_page", web: "contact_page" }, href: "/passport-data" },
  ];
  return <ActionGrid actions={actions} />;
}

function RejectedCard({ profile }: { profile: ProfileView }) {
  return (
    <Card testID="registration-card">
      <RegistrationStatusPill profile={profile} testID="registration-status" />
      <Heading>Pendaftaran tidak dapat dilanjutkan</Heading>
      {profile.rejectionReason && <Body testID="rejection-reason">{profile.rejectionReason}</Body>}
      <Body>Anda dapat mengajukan ulang kapan saja, dengan surat dokter bila ada.</Body>
      <Button testID="reapply-start" label="Ajukan ulang" onPress={() => router.push("/reapply")} />
    </Card>
  );
}

function Journey({ profile }: { profile: ProfileView }) {
  const steps = journey(profile);
  const current = steps.find((s) => !s.done);
  const blocked = profile.screening?.status === "SELESAI" && !isEligible(profile);
  return (
    <>
      {blocked && profile.screening ? (
        <ScreeningResult screening={profile.screening} />
      ) : (
        <CurrentStep profile={profile} step={current?.key ?? "payment"} />
      )}
      <JourneyCard steps={steps} blocked={blocked} />
    </>
  );
}

function CurrentStep({ profile, step }: { profile: ProfileView; step: Step["key"] }) {
  switch (step) {
    case "documents":
      return (
        <NextStepCard
          testID="documents-card"
          title="Foto KTP & video perkenalan"
          body="Unggah foto KTP dan video singkat tentang alasan Anda bergabung. Admin Hub memeriksanya sebelum menerbitkan Member ID."
          action={{ testID: "documents-open", label: "Unggah sekarang", href: "/registration-documents" }}
        />
      );
    case "verification":
      return (
        <Card testID="registration-card">
          <RegistrationStatusPill profile={profile} testID="registration-status" />
          <Heading>Menunggu verifikasi Admin Hub</Heading>
          <Body>
            Admin {profile.hubName ?? "Hub"} akan memeriksa KTP dan data Anda. Didaftarkan {formatDate(profile.createdAt)}.
          </Body>
        </Card>
      );
    case "screening":
      return profile.screening ? (
        <ScreeningCard
          screening={profile.screening}
          audience="member"
          hubName={profile.hubName}
          onFillHealthInfo={() => router.push("/health-info")}
          onBookVisit={() => router.push("/screening-visit")}
        />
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
    case "program":
    case "coach":
      return <ProgramStepCard profile={profile} />;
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

type Href =
  | "/registration-documents"
  | "/agreements"
  | "/passport-data"
  | "/packages"
  | "/invoice"
  | "/member-onboarding"
  | "/program"
  | "/choose-coach"
  | "/coaching"
  | "/community-sessions";

type Action = { testID: string; label: string; href: Href };

function NextStepCard({
  testID,
  title,
  body,
  action,
  secondary,
  pill = "Langkah berikutnya",
}: {
  testID: string;
  title: string;
  body: string;
  action?: Action;
  secondary?: Action;
  pill?: string;
}) {
  return (
    <Card testID={testID}>
      <StatusPill label={pill} tone={action ? "primary" : "neutral"} />
      <Heading>{title}</Heading>
      <Body>{body}</Body>
      {action && <Button testID={action.testID} label={action.label} onPress={() => router.push(action.href)} />}
      {secondary && (
        <Button
          testID={secondary.testID}
          label={secondary.label}
          variant="secondary"
          onPress={() => router.push(secondary.href)}
        />
      )}
    </Card>
  );
}

function ProgramStepCard({ profile }: { profile: ProfileView }) {
  const program = profile.program;
  const reason = program?.versions.find((v) => v.decision?.decision === "DITOLAK")?.decision?.reason;
  switch (program?.status ?? "MENUNGGU_PROGRAM") {
    case "MENUNGGU_PROGRAM":
      return (
        <NextStepCard
          testID="program-card"
          pill="Order program"
          title="Dokter sedang menyusun program Anda"
          body="Program 12 minggu berisi latihan, pola makan, dan nutrisi khusus dari hasil skrining. Kami kirim pemberitahuan begitu siap ditinjau."
        />
      );
    case "PERLU_REVISI":
      return (
        <NextStepCard
          testID="program-card"
          pill="Direvisi dokter"
          title="Dokter sedang merevisi program"
          body={reason ? `Berdasarkan alasan Anda: "${reason}". Kami beri tahu begitu versi baru siap.` : "Kami beri tahu begitu versi baru siap."}
        />
      );
    case "MENUNGGU_PERSETUJUAN":
      return (
        <NextStepCard
          testID="program-card"
          title="Program Anda siap ditinjau"
          body="Baca latihan, pola makan, dan nutrisi khusus dari dokter. Setujui bila sesuai, atau tulis alasannya bila ada yang memberatkan."
          action={{ testID: "program-open", label: "Tinjau program", href: "/program" }}
        />
      );
    case "PILIH_COACH":
      return (
        <NextStepCard
          testID="program-card"
          title="Pilih Health Coach"
          body="Health Coach mendampingi Anda lewat sesi 1:1 sekitar 15 menit, seminggu sekali selama 12 minggu."
          action={{ testID: "choose-coach-open", label: "Pilih Health Coach", href: "/choose-coach" }}
        />
      );
    case "MENUNGGU_JADWAL":
      return profile.membership ? (
        <NextStepCard
          testID="program-card"
          pill="Menunggu jadwal"
          title="Admin Hub menyiapkan jadwal program"
          body={`Bersama ${program?.coach?.name ?? "Health Coach Anda"}. Kami beri tahu tanggal mulai dan sesi komunitas Anda.`}
          secondary={{ testID: "program-open", label: "Lihat program", href: "/program" }}
        />
      ) : (
        <PaymentCard profile={profile} />
      );
    case "BERJALAN":
      return <RunningProgramCard profile={profile} />;
  }
}

const weekOf = (startDate: string) => {
  const [y, m, d] = startDate.split("-").map(Number);
  const start = new Date(y!, m! - 1, d!).getTime();
  return Math.floor((Date.now() - start) / (7 * 86_400_000)) + 1;
};

function RunningProgramCard({ profile }: { profile: ProfileView }) {
  const program = profile.program!;
  const week = program.startDate ? weekOf(program.startDate) : 1;
  const started = week >= 1;
  return (
    <Card testID="program-running-card">
      <StatusPill
        label={started ? `Minggu ${Math.min(week, 12)} dari 12` : `Mulai ${formatLocalDateShort(program.startDate)}`}
        tone="success"
      />
      <Heading>Program 12 minggu</Heading>
      <Body>
        {`${formatLocalDateShort(program.startDate)} – ${formatLocalDateShort(program.endDate)} bersama ${program.coach?.name ?? "Health Coach Anda"}. Pesan satu sesi coaching tiap minggu.`}
      </Body>
      <Button testID="coaching-open" label="Atur sesi coaching" onPress={() => router.push("/coaching")} />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Button testID="program-open" label="Program" variant="secondary" onPress={() => router.push("/program")} />
        </View>
        <View style={{ flex: 1 }}>
          <Button testID="community-open" label="Komunitas" variant="secondary" onPress={() => router.push("/community-sessions")} />
        </View>
      </View>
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

/** Milestones finish on a pushed screen; home shows the change once it is back in view, after the pop transition. */
const REVEAL_AFTER_MS = 350;

/** Progress made on another screen lands after home is back in view; changes while it is open show at once. */
const useRevealedOnFocus = (value: string) => {
  const [shown, setShown] = useState(value);
  const focusedAt = useRef(0);
  useFocusEffect(
    useCallback(() => {
      focusedAt.current = Date.now();
    }, []),
  );
  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => setShown(value), Math.max(0, focusedAt.current + REVEAL_AFTER_MS - Date.now()));
      return () => clearTimeout(timer);
    }, [value]),
  );
  return shown;
};

function JourneyCard({ steps: latest, blocked }: { steps: Step[]; blocked: boolean }) {
  const shownDone = useRevealedOnFocus(
    latest
      .filter((s) => s.done)
      .map((s) => s.key)
      .join(),
  ).split(",");
  const steps = latest.map((s) => ({ ...s, done: shownDone.includes(s.key) }));
  const done = steps.filter((s) => s.done).length;
  const active = blocked ? undefined : steps.find((s) => !s.done);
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
      <LayoutAnimationConfig skipEntering>
        <View style={{ gap: 14, paddingTop: 4 }}>
          {steps.map((step, i) => (
            <StepRow key={step.key} index={i + 1} step={step} active={step === active} />
          ))}
        </View>
      </LayoutAnimationConfig>
    </Card>
  );
}

function StepRow({ index, step, active }: { index: number; step: Step; active: boolean }) {
  const settle = useSettleEnter();
  return (
    <View testID={`journey-step-${step.key}`} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      {step.done ? (
        <Animated.View entering={settle}>
          <SymbolView
            name={{ ios: "checkmark.circle.fill", android: "check_circle", web: "check_circle" }}
            tintColor={brand.success}
            size={28}
          />
        </Animated.View>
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
      <ProgramStepCard profile={profile} />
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
          value={membership.coach?.name ?? profile.program?.coach?.name ?? "Belum dipilih"}
          testID="membership-coach"
          onPress={
            profile.program && ["PILIH_COACH", "MENUNGGU_JADWAL"].includes(profile.program.status)
              ? () => router.push("/choose-coach")
              : undefined
          }
        />
        <ListRow label="Paspor Sehat" value={membership.passportNumber} testID="passport-number" />
        <ListRow label="Kondisi awal (baseline)" value="Lihat" testID="baseline-open" onPress={() => router.push("/baseline")} />
        {onboardedAt && (
          <ListRow
            testID="onboarding-review"
            label="Panduan onboarding"
            value={`Selesai ${formatDateShort(onboardedAt)}`}
            onPress={() => router.push("/member-onboarding")}
          />
        )}
      </ListSection>
    </>
  );
}
