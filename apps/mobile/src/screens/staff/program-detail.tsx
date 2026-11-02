import type { ProgramDetailView, ProgramVersionView } from "@repo/contracts";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { CHEVRON } from "@/components/list";
import { Detail, HealthInfoSummary, ScreeningResult } from "@/components/profile";
import { ProgramContentView, VersionCaption } from "@/components/program";
import { Refresh, ScreenScroll } from "@/components/screen";
import { StatusPill } from "@/components/status-pill";
import { ErrorState, LoadingState } from "@/components/states";
import { useProgramDetail } from "@/hooks/program/use-program";
import { ageFrom, formatDateShort, formatDateTime, formatLocalDate } from "@/lib/format";
import { PROGRAM_STATUS_LABEL, PROGRAM_STATUS_TONE, SEX_LABEL } from "@/lib/labels";
import { useRole } from "@/lib/session";
import { brand, colors, type } from "@/theme/colors";

export function ProgramDetail({ programId }: { programId: string }) {
  const detail = useProgramDetail(programId);
  const { isDoctor } = useRole();
  const program = detail.data;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      {!program ? (
        detail.error ? (
          <ErrorState error={detail.error} onRetry={() => detail.refetch()} />
        ) : (
          <LoadingState />
        )
      ) : (
        <ScreenScroll
          testID="program-detail"
          hasTopBar
          refreshControl={<Refresh refreshing={detail.isRefetching} onRefresh={() => detail.refetch()} />}>
          <View style={{ gap: 12 }}>
            <Title subtitle={memberLine(program)}>{program.profile.fullName}</Title>
            <StatusPill
              label={PROGRAM_STATUS_LABEL[program.status]}
              tone={PROGRAM_STATUS_TONE[program.status]}
              testID="program-status"
            />
          </View>
          {isDoctor ? <DoctorView program={program} /> : <AdminView program={program} />}
        </ScreenScroll>
      )}
    </View>
  );
}

const memberLine = (p: ProgramDetailView) =>
  [p.profile.memberNumber, `${ageFrom(p.profile.birthDate)} th`, SEX_LABEL[p.profile.sex], p.profile.hubName]
    .filter(Boolean)
    .join(" · ");

const openBuilder = (programId: string) =>
  router.push({ pathname: "/program-builder/[programId]", params: { programId } });

function DoctorView({ program }: { program: ProgramDetailView }) {
  const [latest, ...older] = program.versions;
  const rejected = program.status === "PERLU_REVISI" && latest?.decision?.decision === "DITOLAK" ? latest : undefined;
  const screening = program.profile.screening;

  return (
    <>
      {rejected?.decision && (
        <Card testID="program-rejection" style={{ backgroundColor: brand.warningTint }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <SymbolView
              name={{ ios: "exclamationmark.bubble.fill", android: "feedback", web: "feedback" }}
              tintColor={brand.warning}
              size={20}
            />
            <Text style={[type.section, { flex: 1 }]}>Member meminta revisi</Text>
          </View>
          <Text testID="program-rejection-reason" selectable style={{ color: colors.label, fontSize: 16, lineHeight: 23 }}>
            {`“${rejected.decision.reason}”`}
          </Text>
          <Text style={type.caption}>{`Untuk versi ${rejected.version} · ${formatDateTime(rejected.decision.decidedAt)}`}</Text>
        </Card>
      )}

      <DoctorAction program={program} />

      {latest && (
        <View style={{ gap: 12 }}>
          <View style={{ gap: 4 }}>
            <Text accessibilityRole="header" style={type.headline}>
              {program.status === "MENUNGGU_PERSETUJUAN" ? "Program yang dikirim" : "Program terakhir"}
            </Text>
            <VersionCaption version={latest} />
          </View>
          <ProgramContentView content={latest.content} />
        </View>
      )}

      {older.length > 0 && <VersionHistory versions={older} />}

      {screening && (
        <>
          <ScreeningResult screening={screening} />
          {screening.clinicalAssessment && (
            <Card title="Pertimbangan klinis saat skrining">
              <Detail label="Penilaian" value={screening.clinicalAssessment} />
              {screening.examination && <Detail label="Pemeriksaan & hasil" value={screening.examination} />}
            </Card>
          )}
          <HealthInfoSummary screening={screening} />
        </>
      )}
    </>
  );
}

function DoctorAction({ program }: { program: ProgramDetailView }) {
  switch (program.status) {
    case "MENUNGGU_PROGRAM":
      return (
        <Card testID="program-action">
          <Text style={type.section}>Susun program 12 minggu</Text>
          <Text style={type.subhead}>
            {`Member sudah menyetujui ketentuan ${formatDateShort(program.orderedAt)}. Isi 3–5 latihan, pola makan, dan nutrisi khusus, lalu kirim ke member untuk disetujui.`}
          </Text>
          <Button testID="program-build" label="Susun program" onPress={() => openBuilder(program.programId)} />
        </Card>
      );
    case "PERLU_REVISI":
      return (
        <Button testID="program-build" label="Revisi program" onPress={() => openBuilder(program.programId)} />
      );
    case "MENUNGGU_PERSETUJUAN":
      return (
        <Card testID="program-action">
          <Text style={type.subhead}>
            Program sedang ditinjau member. Anda masih bisa mengubahnya sebelum member memutuskan.
          </Text>
          <Button
            testID="program-build"
            label="Ubah sebelum disetujui"
            variant="secondary"
            onPress={() => openBuilder(program.programId)}
          />
        </Card>
      );
    default:
      return (
        <Card testID="program-action">
          <Text style={type.subhead}>
            {program.status === "BERJALAN"
              ? `Program berjalan ${formatLocalDate(program.startDate)} – ${formatLocalDate(program.endDate)}.`
              : "Member sudah menyetujui program ini. Berikutnya member memilih Health Coach dan Admin Hub mengatur jadwalnya."}
          </Text>
        </Card>
      );
  }
}

function VersionHistory({ versions }: { versions: ProgramVersionView[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <View style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={type.section}>
        Riwayat versi
      </Text>
      <View style={{ backgroundColor: colors.surface, borderRadius: 20, borderCurve: "continuous", overflow: "hidden" }}>
        {versions.map((v, i) => {
          const expanded = open === v.version;
          const decision = v.decision?.decision === "DITOLAK" ? "Diminta revisi" : v.decision ? "Disetujui" : "Diganti";
          return (
            <View key={v.version}>
              {i > 0 && <View style={{ height: 1, marginLeft: 16, backgroundColor: colors.hairline }} />}
              <Pressable
                testID={`program-version-${v.version}`}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={`Versi ${v.version}, ${decision}`}
                onPress={() => setOpen(expanded ? null : v.version)}
                style={({ pressed }) => ({
                  padding: 16,
                  gap: 4,
                  backgroundColor: pressed ? colors.hairline : undefined,
                })}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ flex: 1, color: colors.label, fontSize: 16, fontWeight: "600" }}>
                    {`Versi ${v.version} · ${decision}`}
                  </Text>
                  <SymbolView
                    name={CHEVRON}
                    tintColor={colors.tertiaryLabel}
                    size={14}
                    weight="semibold"
                    style={{ transform: [{ rotate: expanded ? "90deg" : "0deg" }] }}
                  />
                </View>
                <Text style={type.caption}>{`${v.author.name} · ${formatDateShort(v.createdAt)}`}</Text>
                {v.decision?.reason ? (
                  <Text style={{ color: colors.label, fontSize: 15, lineHeight: 21 }}>{`“${v.decision.reason}”`}</Text>
                ) : null}
              </Pressable>
              {expanded && (
                <View style={{ paddingHorizontal: 12, paddingBottom: 16, gap: 16 }}>
                  <ProgramContentView content={v.content} />
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function AdminView({ program }: { program: ProgramDetailView }) {
  const active = program.profile.membership?.status === "AKTIF";
  return (
    <>
      <AdminAction program={program} active={active} />
      <Card title="Pelaksanaan program" testID="program-summary">
        <Row label="Health Coach" value={program.coach?.name ?? "Belum dipilih member"} testID="program-coach" />
        <Row label="Membership" value={active ? "Aktif" : "Belum aktif"} testID="program-membership" />
        <Row label="Order program" value={formatDateShort(program.orderedAt)} />
        {program.startDate && <Row label="Mulai" value={formatLocalDate(program.startDate)} testID="program-start" />}
        {program.endDate && <Row label="Berakhir" value={formatLocalDate(program.endDate)} testID="program-end" />}
      </Card>
      <Text style={[type.caption, { marginHorizontal: 4 }]}>
        Isi program hanya dapat dilihat dokter, Health Coach member, dan member sendiri.
      </Text>
    </>
  );
}

function AdminAction({ program, active }: { program: ProgramDetailView; active: boolean }) {
  if (program.status === "MENUNGGU_JADWAL" && active)
    return (
      <Card testID="program-action">
        <Text style={type.section}>Siap dijadwalkan</Text>
        <Text style={type.subhead}>
          {`${program.coach?.name ?? "Health Coach"} sudah dipilih dan membership aktif. Tentukan tanggal mulai program 12 minggu dan sesi komunitasnya.`}
        </Text>
        <Button
          testID="program-schedule"
          label="Atur jadwal pelaksanaan"
          onPress={() =>
            router.push({ pathname: "/implementation/[programId]", params: { programId: program.programId } })
          }
        />
      </Card>
    );
  const message: Record<ProgramDetailView["status"], string> = {
    MENUNGGU_PROGRAM: "Dokter sedang menyusun program untuk member ini.",
    MENUNGGU_PERSETUJUAN: "Member sedang meninjau program dari dokter.",
    PERLU_REVISI: "Member meminta dokter merevisi program.",
    PILIH_COACH: "Member sudah menyetujui program dan sedang memilih Health Coach.",
    MENUNGGU_JADWAL:
      "Member sudah memilih Health Coach. Jadwal bisa diatur setelah pembayaran diverifikasi dan membership aktif.",
    BERJALAN: `Program berjalan ${formatLocalDate(program.startDate)} – ${formatLocalDate(program.endDate)}.`,
  };
  return (
    <Card testID="program-action">
      <Text style={type.subhead}>{message[program.status]}</Text>
    </Card>
  );
}
