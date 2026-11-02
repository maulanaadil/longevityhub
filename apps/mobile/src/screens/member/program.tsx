import type { ProgramView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Alert, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Body, Card, Heading } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { ProgramContentView, VersionCaption } from "@/components/program";
import { Refresh, ScreenScroll } from "@/components/screen";
import { EmptyState, ErrorState, InlineError, LoadingState } from "@/components/states";
import { StatusPill } from "@/components/status-pill";
import { decideProgram, useMemberProgramCache, useMyProgram } from "@/hooks/use-program";
import { formatLocalDate } from "@/lib/format";
import { PROGRAM_STATUS_LABEL, PROGRAM_STATUS_TONE } from "@/lib/labels";
import { colors } from "@/theme/colors";

const MEMBER_STATUS_LABEL: Partial<Record<ProgramView["status"], string>> = {
  MENUNGGU_PROGRAM: "Disusun dokter",
  MENUNGGU_PERSETUJUAN: "Perlu persetujuan Anda",
  PERLU_REVISI: "Direvisi dokter",
  PILIH_COACH: "Disetujui",
  MENUNGGU_JADWAL: "Disetujui",
};

export function MemberProgramScreen() {
  const program = useMyProgram();
  const cache = useMemberProgramCache();
  const approve = useMutation({
    mutationFn: () => decideProgram({ decision: "DISETUJUI" }),
    onSuccess: (profile) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache(profile);
      router.replace("/choose-coach");
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  if (program.isPending) return <LoadingState />;
  if (program.isError) return <ErrorState error={program.error} onRetry={() => program.refetch()} />;

  const p = program.data;
  const [latest, ...older] = p.versions;
  const reviewing = p.status === "MENUNGGU_PERSETUJUAN" && latest && !latest.decision;
  const rejected = p.versions.find((v) => v.decision?.decision === "DITOLAK");

  const confirmApprove = () =>
    Alert.alert("Setujui program ini?", "Berikutnya Anda memilih Health Coach yang mendampingi selama 12 minggu.", [
      { text: "Batal", style: "cancel" },
      { text: "Setujui", onPress: () => approve.mutate() },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <ScreenScroll
        testID="member-program"
        hasTopBar
        refreshControl={<Refresh refreshing={program.isRefetching} onRefresh={() => program.refetch()} />}>
        <View style={{ gap: 12 }}>
          <StatusPill
            testID="member-program-status"
            label={MEMBER_STATUS_LABEL[p.status] ?? PROGRAM_STATUS_LABEL[p.status]}
            tone={reviewing ? "primary" : PROGRAM_STATUS_TONE[p.status]}
          />
          <Title
            subtitle={
              p.startDate && p.endDate
                ? `${formatLocalDate(p.startDate)} – ${formatLocalDate(p.endDate)}`
                : "Disusun dokter dari hasil skrining Anda. Lakukan setiap hari dan catat di Paspor Sehat."
            }>
            Program 12 minggu
          </Title>
        </View>

        {!latest ? (
          <EmptyState
            testID="member-program-pending"
            title="Dokter sedang menyusun program Anda"
            message="Kami kirim pemberitahuan begitu program siap ditinjau."
          />
        ) : (
          <>
            {p.status === "PERLU_REVISI" && rejected?.decision?.reason && (
              <Card testID="member-program-revising">
                <Heading>Dokter sedang merevisi</Heading>
                <Body>{`Alasan Anda: "${rejected.decision.reason}"`}</Body>
                <Body>Kami beri tahu begitu versi baru siap ditinjau.</Body>
              </Card>
            )}
            <VersionCaption version={latest} />
            <ProgramContentView content={latest.content} />
            {older.length > 0 && (
              <Text style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18 }}>
                {older
                  .map((v) =>
                    v.decision?.decision === "DITOLAK"
                      ? `Versi ${v.version} Anda tolak: ${v.decision.reason}`
                      : `Versi ${v.version}`,
                  )
                  .join("\n")}
              </Text>
            )}
          </>
        )}

        {reviewing && (
          <View style={{ gap: 12 }}>
            <InlineError error={approve.error} />
            <Button testID="program-approve" label="Setujui program" loading={approve.isPending} onPress={confirmApprove} />
            <Button
              testID="program-reject"
              label="Belum sesuai, minta revisi"
              variant="outline"
              disabled={approve.isPending}
              onPress={() => router.push("/program-reject")}
            />
            <Text style={{ color: colors.secondaryLabel, fontSize: 13, textAlign: "center", lineHeight: 18 }}>
              Ada yang memberatkan? Tuliskan alasannya, dokter akan menyesuaikan program.
            </Text>
          </View>
        )}
        {p.status === "PILIH_COACH" && (
          <Button testID="program-choose-coach" label="Pilih Health Coach" onPress={() => router.push("/choose-coach")} />
        )}
      </ScreenScroll>
    </View>
  );
}
