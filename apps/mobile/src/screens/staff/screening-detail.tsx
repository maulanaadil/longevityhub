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
import { useState, type ReactNode } from "react";
import { Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card, Row } from "@/components/card";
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
import { colors, type } from "@/theme/colors";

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
              {screening.status === "MENUNGGU_SKRINING" && (
                <StatusPill
                  label={`${screening.overdue ? "Lewat tenggat" : "Tenggat"} ${formatDueDate(screening.dueAt)}`}
                  tone={screening.overdue ? "warning" : "neutral"}
                  testID="screening-due"
                />
              )}
            </View>
          </View>

          {screening.healthInfo ? (
            <HealthInfoSummary screening={screening} />
          ) : (
            <Card testID="health-info-missing">
              <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
                Member belum mengisi informasi kesehatan awal. Status skrining ditetapkan setelah data member masuk.
              </Text>
            </Card>
          )}

          <ProfileSummary profile={screening.profile} title="Data member" />

          {screening.status === "SELESAI" ? (
            <>
              <ScreeningResult screening={screening} />
              <Card title="Ringkasan anamnesis dan pemeriksaan">
                {screening.anamnesis && (
                  <>
                    <Detail label="Keluhan / tujuan" value={screening.anamnesis.complaintsGoals} />
                    <Detail label="Riwayat relevan" value={screening.anamnesis.relevantHistory || "–"} />
                    <Detail label="Obat / suplemen / alergi" value={screening.anamnesis.medicationsAllergies || "–"} />
                  </>
                )}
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
  const [complaintsGoals, setComplaintsGoals] = useState("");
  const [relevantHistory, setRelevantHistory] = useState("");
  const [medicationsAllergies, setMedicationsAllergies] = useState("");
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
        anamnesis: {
          complaintsGoals: complaintsGoals.trim(),
          relevantHistory: relevantHistory.trim(),
          medicationsAllergies: medicationsAllergies.trim(),
        },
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
    complaintsGoals.trim().length >= 3 &&
    examination.trim().length >= 3 &&
    clinicalAssessment.trim().length >= 3 &&
    healthStatus !== null &&
    directive !== null &&
    (!notesRequired || directiveNotes.trim().length > 0);

  return (
    <View style={{ gap: 28, marginTop: 8 }} testID="screening-form">
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={type.headline}>
          Form hasil skrining
        </Text>
        <Text style={type.subhead}>Isi saat member diperiksa di Hub. Bertanda opsional boleh dikosongkan.</Text>
      </View>
      <TextField
        testID="screening-location"
        label="Lokasi (opsional)"
        placeholder="Contoh: Hub Jakarta Selatan"
        maxLength={200}
        value={location}
        onChangeText={setLocation}
      />

      <FormSection title="2. Anamnesis">
        <TextField
          testID="screening-complaints"
          label="Keluhan / tujuan"
          placeholder="Keluhan utama dan tujuan member mengikuti program"
          multiline
          maxLength={2000}
          value={complaintsGoals}
          onChangeText={setComplaintsGoals}
        />
        <TextField
          testID="screening-history"
          label="Riwayat relevan (opsional)"
          placeholder="Penyakit, operasi, rawat inap, gaya hidup"
          multiline
          maxLength={2000}
          value={relevantHistory}
          onChangeText={setRelevantHistory}
        />
        <TextField
          testID="screening-medications"
          label="Obat / suplemen / alergi (opsional)"
          placeholder="Nama obat/suplemen dan dosis, serta alergi"
          multiline
          maxLength={2000}
          value={medicationsAllergies}
          onChangeText={setMedicationsAllergies}
        />
      </FormSection>

      <FormSection title="3. Pemeriksaan">
        <TextField
          testID="screening-examination"
          label="Pemeriksaan & hasil"
          placeholder="Contoh: TD 130/85 mmHg, BMI 27"
          multiline
          maxLength={4000}
          value={examination}
          onChangeText={setExamination}
        />
      </FormSection>

      <FormSection title="4. Penilaian">
        <TextField
          testID="screening-assessment"
          label="Pertimbangan klinis"
          placeholder="Penilaian keamanan keikutsertaan dalam program"
          hint="Jangan memberi diagnosis administratif."
          multiline
          maxLength={4000}
          value={clinicalAssessment}
          onChangeText={setClinicalAssessment}
        />
      </FormSection>

      <FormSection title="5. Penetapan status">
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
      </FormSection>

      {directives.length > 1 && (
        <FormSection title="Arahan">
          {directives.map((d) => (
            <OptionRow
              key={d}
              testID={`directive-${d}`}
              label={DIRECTIVE_LABEL[d]}
              selected={directive === d}
              onPress={() => setDirective(d)}
            />
          ))}
        </FormSection>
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

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={type.section}>
        {title}
      </Text>
      {children}
    </View>
  );
}
