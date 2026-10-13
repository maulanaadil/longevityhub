import { RedFlag, type HealthInfoRequest, type ScreeningView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Button } from "@/components/button";
import { Card, SectionLabel } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { OptionRow } from "@/components/option-row";
import { ScreenScroll } from "@/components/screen";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useRegistration, useSetRegistration } from "@/hooks/use-registration";
import { api } from "@/lib/api";
import { RED_FLAG_LABEL } from "@/lib/labels";
import { brand, colors } from "@/theme/colors";

export function HealthInfoForm() {
  const registration = useRegistration();
  const setRegistration = useSetRegistration();
  const saved = registration.data?.screening?.healthInfo;

  const [complaintsGoals, setComplaintsGoals] = useState(saved?.complaintsGoals ?? "");
  const [medicalHistory, setMedicalHistory] = useState(saved?.medicalHistory ?? "");
  const [medicationsAllergies, setMedicationsAllergies] = useState(saved?.medicationsAllergies ?? "");
  const [activityLimitations, setActivityLimitations] = useState(saved?.activityLimitations ?? "");
  const [redFlags, setRedFlags] = useState<RedFlag[]>(saved?.redFlags ?? []);

  const toggle = (flag: RedFlag) =>
    setRedFlags((current) => (current.includes(flag) ? current.filter((f) => f !== flag) : [...current, flag]));

  const submit = useMutation({
    mutationFn: () => {
      const body: HealthInfoRequest = {
        complaintsGoals: complaintsGoals.trim(),
        medicalHistory: medicalHistory.trim(),
        medicationsAllergies: medicationsAllergies.trim(),
        activityLimitations: activityLimitations.trim(),
        redFlags,
      };
      return api.put<ScreeningView>("/v1/me/screening/health-info", body);
    },
    onSuccess: (screening) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (registration.data) setRegistration({ ...registration.data, screening });
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <ScreenScroll testID="health-info-form" hasTopBar>
        <Title subtitle="Isi dengan jujur dan sesuai kondisi saat ini. Dokter Hub akan membahasnya bersama Anda saat skrining.">
          Informasi kesehatan awal
        </Title>

        <TextField
          testID="health-complaints"
          label="Keluhan atau tujuan Anda"
          placeholder="Contoh: ingin menurunkan berat badan, sering lelah"
          multiline
          maxLength={2000}
          value={complaintsGoals}
          onChangeText={setComplaintsGoals}
        />
        <TextField
          testID="health-history"
          label="Riwayat kesehatan"
          placeholder="Penyakit, operasi, atau rawat inap. Tulis “Tidak ada” bila tidak ada."
          multiline
          maxLength={2000}
          value={medicalHistory}
          onChangeText={setMedicalHistory}
        />
        <TextField
          testID="health-medications"
          label="Obat, suplemen, dan alergi"
          placeholder="Nama obat/suplemen dan dosis, serta alergi"
          multiline
          maxLength={2000}
          value={medicationsAllergies}
          onChangeText={setMedicationsAllergies}
        />
        <TextField
          testID="health-limitations"
          label="Keterbatasan aktivitas"
          placeholder="Contoh: nyeri lutut saat naik tangga"
          multiline
          maxLength={2000}
          value={activityLimitations}
          onChangeText={setActivityLimitations}
        />

        <SectionLabel>Apakah saat ini Anda mengalami?</SectionLabel>
        <View style={{ gap: 12 }}>
          {RedFlag.options.map((flag) => (
            <OptionRow
              key={flag}
              testID={`red-flag-${flag}`}
              label={RED_FLAG_LABEL[flag]}
              selected={redFlags.includes(flag)}
              onPress={() => toggle(flag)}
            />
          ))}
        </View>
        <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 20 }}>
          Kosongkan bila tidak ada.
        </Text>

        {redFlags.length > 0 && (
          <Card testID="red-flag-warning">
            <Text style={{ color: brand.danger, fontSize: 17, fontWeight: "600" }}>Segera cari pertolongan</Text>
            <Text style={{ color: colors.label, fontSize: 15, lineHeight: 21 }}>
              Hentikan aktivitas dan hubungi petugas Hub atau fasilitas kesehatan terdekat. Hub bukan layanan
              kegawatdaruratan.
            </Text>
          </Card>
        )}

        <InlineError error={submit.error} />
        <Button
          testID="health-info-submit"
          label="Kirim ke dokter"
          loading={submit.isPending}
          disabled={complaintsGoals.trim().length < 3}
          onPress={() => submit.mutate()}
        />
      </ScreenScroll>
    </View>
  );
}
