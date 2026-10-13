import {
  DIRECTIVES_BY_STATUS,
  type DecideScreeningRequest,
  type HealthStatus,
  type ScreeningDetailView,
  type ScreeningDirective,
} from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card, Row, SectionLabel } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { OptionRow } from "@/components/option-row";
import { Detail, HealthInfoSummary, ProfileSummary, ScreeningResult } from "@/components/profile";
import { Refresh, ScreenScroll } from "@/components/screen";
import { StatusPill } from "@/components/status-pill";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useScreeningCache, useScreeningDetail } from "@/hooks/use-screening";
import { api } from "@/lib/api";
import { formatDueDate } from "@/lib/format";
import { DIRECTIVE_LABEL, HEALTH_STATUS_OPTIONS, SCREENING_STATUS_LABEL } from "@/lib/labels";
import { useRole } from "@/lib/session";
import { brand, colors } from "@/theme/colors";

export function ScreeningDetail({ screeningId }: { screeningId: string }) {
  const detail = useScreeningDetail(screeningId);
  const { isDoctor } = useRole();
  const screening = detail.data;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      {!screening ? (
        detail.error ? (
          <ErrorState error={detail.error} onRetry={() => detail.refetch()} />
        ) : (
          <LoadingState />
        )
      ) : (
        <ScreenScroll
          testID="screening-detail"
          hasTopBar
          refreshControl={<Refresh refreshing={detail.isRefetching} onRefresh={() => detail.refetch()} />}>
          <View style={{ gap: 12 }}>
            <Title subtitle={screening.profile.memberNumber ?? undefined}>{screening.profile.fullName}</Title>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              <StatusPill
                label={SCREENING_STATUS_LABEL[screening.status]}
                tone={screening.status === "SELESAI" ? "success" : "primary"}
                testID="screening-status"
              />
              {screening.overdue && screening.status === "MENUNGGU_SKRINING" && (
                <StatusPill label="Lewat tenggat" tone="warning" />
              )}
            </View>
          </View>

          {screening.status === "MENUNGGU_SKRINING" && (
            <Card>
              <Row label="Tenggat skrining" value={formatDueDate(screening.dueAt)} testID="screening-due" />
              <Text style={{ color: screening.overdue ? brand.warning : colors.secondaryLabel, fontSize: 13 }}>
                maks. 2 hari kerja sejak verifikasi
              </Text>
            </Card>
          )}

          <ProfileSummary profile={screening.profile} title="Data member" />

          {screening.healthInfo ? (
            <HealthInfoSummary screening={screening} />
          ) : (
            <Card testID="health-info-missing">
              <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
                Member belum mengisi informasi kesehatan awal. Status skrining ditetapkan setelah data member masuk.
              </Text>
            </Card>
          )}

          {screening.status === "SELESAI" ? (
            <>
              <ScreeningResult screening={screening} />
              <Card title="Ringkasan pemeriksaan">
                {screening.examination && <Detail label="Pemeriksaan & hasil" value={screening.examination} />}
                {screening.clinicalAssessment && (
                  <Detail label="Pertimbangan klinis" value={screening.clinicalAssessment} />
                )}
                {screening.location && <Detail label="Lokasi" value={screening.location} />}
              </Card>
            </>
          ) : isDoctor && screening.healthInfo ? (
            <ResultForm screeningId={screeningId} />
          ) : !isDoctor ? (
            <Card>
              <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
                Menunggu hasil skrining. Hanya dokter yang dapat menetapkan status.
              </Text>
            </Card>
          ) : null}
        </ScreenScroll>
      )}
    </View>
  );
}

function ResultForm({ screeningId }: { screeningId: string }) {
  const [examination, setExamination] = useState("");
  const [clinicalAssessment, setClinicalAssessment] = useState("");
  const [healthStatus, setHealthStatus] = useState<HealthStatus | null>(null);
  const [directive, setDirective] = useState<ScreeningDirective | null>(null);
  const [directiveNotes, setDirectiveNotes] = useState("");
  const [location, setLocation] = useState("");
  const cache = useScreeningCache();

  const directives = healthStatus ? DIRECTIVES_BY_STATUS[healthStatus] : [];
  const notesRequired = healthStatus !== null && healthStatus !== "HIJAU";

  const chooseStatus = (status: HealthStatus) => {
    setHealthStatus(status);
    const options = DIRECTIVES_BY_STATUS[status];
    setDirective(options.length === 1 ? options[0]! : null);
  };

  const decide = useMutation({
    mutationFn: () => {
      const body: DecideScreeningRequest = {
        examination: examination.trim(),
        clinicalAssessment: clinicalAssessment.trim(),
        healthStatus: healthStatus!,
        directive: directive!,
        ...(directiveNotes.trim() ? { directiveNotes: directiveNotes.trim() } : {}),
        ...(location.trim() ? { location: location.trim() } : {}),
      };
      return api.post<ScreeningDetailView>(`/v1/screenings/${screeningId}/decision`, body);
    },
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache(view);
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const ready =
    examination.trim().length >= 3 &&
    clinicalAssessment.trim().length >= 3 &&
    healthStatus !== null &&
    directive !== null &&
    (!notesRequired || directiveNotes.trim().length > 0);

  return (
    <View style={{ gap: 20 }} testID="screening-form">
      <SectionLabel>Form hasil skrining</SectionLabel>
      <TextField
        testID="screening-examination"
        label="Pemeriksaan & hasil"
        placeholder="Contoh: TD 130/85 mmHg, BMI 27"
        multiline
        maxLength={4000}
        value={examination}
        onChangeText={setExamination}
      />
      <TextField
        testID="screening-assessment"
        label="Pertimbangan klinis"
        placeholder="Ringkasan anamnesis dan penilaian keamanan keikutsertaan"
        hint="Jangan memberi diagnosis administratif."
        multiline
        maxLength={4000}
        value={clinicalAssessment}
        onChangeText={setClinicalAssessment}
      />

      <SectionLabel>Status hasil skrining</SectionLabel>
      <View style={{ gap: 12 }}>
        {HEALTH_STATUS_OPTIONS.map((o) => (
          <OptionRow
            key={o.value}
            testID={`health-status-${o.value}`}
            label={o.label}
            description={o.description}
            selected={healthStatus === o.value}
            onPress={() => chooseStatus(o.value)}
          />
        ))}
      </View>

      {directives.length > 1 && (
        <>
          <SectionLabel>Arahan</SectionLabel>
          <View style={{ gap: 12 }}>
            {directives.map((d) => (
              <OptionRow
                key={d}
                testID={`directive-${d}`}
                label={DIRECTIVE_LABEL[d]}
                selected={directive === d}
                onPress={() => setDirective(d)}
              />
            ))}
          </View>
        </>
      )}
      {directives.length === 1 && directive && <Row label="Arahan" value={DIRECTIVE_LABEL[directive]} />}

      {healthStatus && (
        <TextField
          testID="screening-directive-notes"
          label={notesRequired ? "Catatan pembatasan, monitoring, atau rujukan" : "Catatan (opsional)"}
          placeholder="Contoh: pantau tekanan darah tiap minggu"
          multiline
          maxLength={2000}
          value={directiveNotes}
          onChangeText={setDirectiveNotes}
        />
      )}
      <TextField
        testID="screening-location"
        label="Lokasi (opsional)"
        placeholder="Contoh: Hub Jakarta Selatan"
        maxLength={200}
        value={location}
        onChangeText={setLocation}
      />
      <InlineError error={decide.error} />
      <Button
        testID="screening-submit"
        label="Simpan hasil skrining"
        loading={decide.isPending}
        disabled={!ready}
        onPress={() => decide.mutate()}
      />
    </View>
  );
}
