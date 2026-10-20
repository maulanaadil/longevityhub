import { AGREEMENT_DOCUMENTS, AgreementType, type ProfileView, type ScreeningView } from "@repo/contracts";
import { Text, View } from "react-native";
import Animated, { Easing, FadeInDown } from "react-native-reanimated";

import { Card, Row } from "@/components/card";
import { StatusPill } from "@/components/status-pill";
import { useMySchedules } from "@/hooks/use-my-schedules";
import { ageFrom, formatLocalDate, formatDate, formatDateTime, formatDueDate, formatScheduleLong } from "@/lib/format";
import { Button } from "@/components/button";
import {
  COMMUNICATION_PREFERENCE_LABEL,
  DIRECTIVE_LABEL,
  ELIGIBILITY_LABEL,
  ELIGIBILITY_TONE,
  HEALTH_STATUS_LABEL,
  HEALTH_STATUS_TONE,
  MEMBERSHIP_STATUS_LABEL,
  PERIOD_LABEL,
  RED_FLAG_LABEL,
  SCREENING_STATUS_LABEL,
  SEX_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
} from "@/lib/labels";
import { brand, colors } from "@/theme/colors";

const ON_CARD_MUTED = "rgba(255,255,255,0.85)";
const CARD_ENTER = FadeInDown.duration(320).easing(Easing.bezier(0.23, 1, 0.32, 1));

type Profile = Omit<ProfileView, "screening">;

export function ProfileSummary({ profile, title = "Data pendaftar" }: { profile: Profile; title?: string }) {
  return (
    <Card title={title} testID="profile-summary">
      <Row label="Nama lengkap" value={profile.fullName} testID="profile-name" />
      <Row label="Tanggal lahir" value={`${formatLocalDate(profile.birthDate)} (${ageFrom(profile.birthDate)} th)`} />
      <Row label="Jenis kelamin" value={SEX_LABEL[profile.sex]} />
      <Row label="Telepon" value={profile.phone} />
      <Row label="Hub" value={profile.hubName} />
      <Row label="Tanggal daftar" value={formatDate(profile.createdAt)} />
      {profile.memberNumber && <Row label="Member ID" value={profile.memberNumber} />}
    </Card>
  );
}

export function RegistrationStatusPill({ profile, testID }: { profile: Pick<Profile, "status">; testID?: string }) {
  return <StatusPill label={STATUS_LABEL[profile.status]} tone={STATUS_TONE[profile.status]} testID={testID} />;
}

export function MemberIdCard({ profile }: { profile: Profile }) {
  const membership = profile.membership;
  return (
    <Animated.View entering={CARD_ENTER}>
      <View
        testID="member-card"
        style={{
          backgroundColor: brand.success,
          borderRadius: 24,
          borderCurve: "continuous",
          padding: 24,
          gap: 22,
          overflow: "hidden",
          boxShadow: "0 12px 28px rgba(62, 142, 47, 0.28)",
        }}>
        <View
          style={{
            position: "absolute",
            right: -60,
            top: -60,
            width: 180,
            height: 180,
            borderRadius: 90,
            backgroundColor: brand.accentLight,
            opacity: 0.35,
          }}
        />
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: ON_CARD_MUTED, fontSize: 13, fontWeight: "600", letterSpacing: 0.8 }}>MEMBER ILCH</Text>
          <Text testID="membership-status" style={{ color: brand.onPrimary, fontSize: 13, fontWeight: "600" }}>
            {membership ? `Membership ${MEMBERSHIP_STATUS_LABEL[membership.status].toLowerCase()}` : "Terverifikasi"}
          </Text>
        </View>
        <View style={{ gap: 4 }}>
          <Text style={{ color: ON_CARD_MUTED, fontSize: 13 }}>Member ID</Text>
          <Text
            testID="member-number"
            selectable
            style={{ color: brand.onPrimary, fontSize: 26, fontWeight: "600", fontVariant: ["tabular-nums"], letterSpacing: 0.5 }}>
            {profile.memberNumber}
          </Text>
        </View>
        <View style={{ gap: 2 }}>
          <Text style={{ color: brand.onPrimary, fontSize: 17, fontWeight: "600" }}>{profile.fullName}</Text>
          <Text
            testID={membership ? "membership-validity" : undefined}
            style={{ color: ON_CARD_MUTED, fontSize: 15, lineHeight: 20 }}>
            {membership
              ? `${membership.packageName} · ${PERIOD_LABEL[membership.period]} · s.d. ${formatLocalDate(membership.endDate)}`
              : `${profile.hubName ?? "Hub"} · sejak ${formatDate(profile.verifiedAt)}`}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
}

export function ScreeningCard({
  screening,
  audience,
  hubName,
  onFillHealthInfo,
}: {
  screening: ScreeningView;
  audience: "member" | "staff";
  hubName?: string | null;
  onFillHealthInfo?: () => void;
}) {
  if (screening.status === "SELESAI") return <ScreeningResult screening={screening} />;
  const needsHealthInfo = !screening.healthInfoSubmitted;
  return (
    <Card testID="screening-card">
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <StatusPill label={SCREENING_STATUS_LABEL[screening.status]} tone="primary" testID="screening-status" />
        {screening.overdue && <StatusPill label="Lewat tenggat" tone="warning" />}
        {needsHealthInfo ? (
          audience === "staff" && <StatusPill label="Menunggu data member" tone="neutral" />
        ) : (
          <StatusPill label="Informasi kesehatan terkirim" tone="success" />
        )}
      </View>
      <Text style={{ color: colors.label, fontSize: 20, fontWeight: "600", letterSpacing: -0.3 }}>Skrining awal di Hub</Text>
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        {audience === "staff"
          ? "Dokter Hub melakukan skrining saat member datang ke Hub."
          : `Datang ke ${hubName ?? "Hub"} untuk diperiksa dokter. Bawa KTP asli serta daftar obat atau suplemen yang Anda konsumsi.`}
      </Text>
      {audience === "member" && <ScreeningVisit />}
      <Row label="Tenggat" value={formatDueDate(screening.dueAt)} testID="screening-due" />
      <Text style={{ color: screening.overdue ? brand.warning : colors.secondaryLabel, fontSize: 13 }}>
        maks. 2 hari kerja sejak verifikasi
      </Text>
      {audience === "member" && onFillHealthInfo && (
        <>
          {needsHealthInfo && (
            <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
              Isi informasi kesehatan sebelum datang agar dokter dapat bersiap.
            </Text>
          )}
          <Button
            testID="health-info-open"
            label={needsHealthInfo ? "Isi informasi kesehatan" : "Ubah informasi kesehatan"}
            variant={needsHealthInfo ? "primary" : "secondary"}
            onPress={onFillHealthInfo}
          />
        </>
      )}
    </Card>
  );
}

function ScreeningVisit() {
  const visit = useMySchedules().data?.find((s) => s.type === "SKRINING" && s.status === "TERJADWAL");
  return visit ? (
    <View testID="screening-visit" style={{ gap: 4 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>Jadwal kedatangan</Text>
      <Text selectable style={{ color: colors.label, fontSize: 17, fontWeight: "600" }}>
        {formatScheduleLong(visit.startsAt)}
      </Text>
      <Text selectable style={{ color: colors.secondaryLabel, fontSize: 15 }}>
        {`${visit.location} · ${visit.officer.name}`}
      </Text>
    </View>
  ) : (
    <Text testID="screening-visit-pending" style={{ color: colors.label, fontSize: 15, lineHeight: 21 }}>
      Admin Hub akan menghubungi Anda untuk menentukan jadwal kedatangan.
    </Text>
  );
}

export function ScreeningResult({ screening }: { screening: ScreeningView }) {
  if (!screening.healthStatus || !screening.directive || !screening.eligibility) return null;
  return (
    <Card testID="screening-result" title="Hasil skrining awal">
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <StatusPill
          label={HEALTH_STATUS_LABEL[screening.healthStatus]}
          tone={HEALTH_STATUS_TONE[screening.healthStatus]}
          testID="screening-health-status"
        />
        <StatusPill
          label={ELIGIBILITY_LABEL[screening.eligibility]}
          tone={ELIGIBILITY_TONE[screening.eligibility]}
          testID="screening-eligibility"
        />
      </View>
      <Detail label="Arahan" value={DIRECTIVE_LABEL[screening.directive]} />
      {screening.directiveNotes && (
        <Detail label="Catatan pembatasan, monitoring, atau rujukan" value={screening.directiveNotes} />
      )}
      <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>Ditetapkan dokter {formatDateTime(screening.decidedAt)}</Text>
    </Card>
  );
}

export function HealthInfoSummary({ screening }: { screening: ScreeningView }) {
  const info = screening.healthInfo;
  if (!info) return null;
  return (
    <Card title="Informasi kesehatan awal dari member" testID="health-info-summary">
      <Detail label="Keluhan / tujuan" value={info.complaintsGoals} />
      <Detail label="Riwayat kesehatan" value={info.medicalHistory || "–"} />
      <Detail label="Obat / suplemen / alergi" value={info.medicationsAllergies || "–"} />
      <Detail label="Keterbatasan aktivitas" value={info.activityLimitations || "–"} />
      <Detail
        label="Tanda bahaya"
        value={info.redFlags.length ? info.redFlags.map((f) => RED_FLAG_LABEL[f]).join(", ") : "Tidak ada"}
      />
      <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>Dikirim {formatDateTime(info.submittedAt)}</Text>
    </Card>
  );
}

export function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontWeight: "500" }}>{label}</Text>
      <Text selectable style={{ color: colors.label, fontSize: 15, lineHeight: 21 }}>
        {value}
      </Text>
    </View>
  );
}

export function AgreementsSummary({ profile }: { profile: Pick<ProfileView, "agreements"> }) {
  const question = profile.agreements.find((a) => a.notes)?.notes;
  return (
    <Card title="Ketentuan & persetujuan" testID="agreements-summary">
      {AgreementType.options.map((type) => {
        const doc = AGREEMENT_DOCUMENTS[type];
        const record = profile.agreements.find((a) => a.type === type);
        const current = record?.version === doc.version;
        return (
          <View key={type} style={{ gap: 6 }}>
            <Text style={{ color: colors.label, fontSize: 15 }}>{doc.required ? doc.title : `${doc.title} (opsional)`}</Text>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              {!record ? (
                <StatusPill label="Belum" />
              ) : record.accepted ? (
                <StatusPill label={current ? "Disetujui" : "Versi lama"} tone={current ? "success" : "warning"} />
              ) : (
                <StatusPill label="Tidak disetujui" tone={doc.required ? "danger" : "neutral"} />
              )}
              {record && <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>{formatDateTime(record.decidedAt)}</Text>}
            </View>
          </View>
        );
      })}
      {question && <Detail label="Pertanyaan dari member" value={question} />}
    </Card>
  );
}

type PassportData = Pick<ProfileView, "address" | "communicationPreference" | "emergencyContact">;

export function PassportDataSummary({ profile, footer }: { profile: PassportData; footer?: string }) {
  if (!profile.address && !profile.emergencyContact) return null;
  const contact = profile.emergencyContact;
  return (
    <Card title="Data diri & kontak darurat" footer={footer} testID="passport-data-summary">
      <Detail label="Alamat" value={profile.address ?? "–"} />
      <Row
        label="Preferensi komunikasi"
        value={profile.communicationPreference && COMMUNICATION_PREFERENCE_LABEL[profile.communicationPreference]}
      />
      {contact && (
        <>
          <Row label="Kontak darurat" value={`${contact.name} (${contact.relationship})`} />
          <Row label="Nomor HP kontak darurat" value={contact.phone} />
        </>
      )}
    </Card>
  );
}
