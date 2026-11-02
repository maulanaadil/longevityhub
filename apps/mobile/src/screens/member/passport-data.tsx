import { EMERGENCY_RELATIONSHIPS, type CommunicationPreference, type PassportDataRequest, type ProfileView } from "@repo/contracts";
import { ChoiceField } from "@repo/ui/native";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Button } from "@/components/button";
import { SectionLabel } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { OptionRow } from "@/components/option-row";
import { ScreenScroll } from "@/components/screen";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useRegistration, useSetRegistration } from "@/hooks/registration/use-registration";
import { ApiError } from "@/config/http";
import { api } from "@/services";
import { COMMUNICATION_PREFERENCE_OPTIONS } from "@/lib/labels";
import { brand, colors } from "@/theme/colors";

type Field = keyof PassportDataRequest;
type FieldErrors = Partial<Record<Field, string>>;
type Draft = Omit<PassportDataRequest, "communicationPreference"> & {
  communicationPreference: CommunicationPreference | null;
};

const FIELDS: Field[] = [
  "address",
  "communicationPreference",
  "emergencyContactName",
  "emergencyContactRelationship",
  "emergencyContactPhone",
];

const validate = (d: Draft): FieldErrors => {
  const errors: FieldErrors = {};
  if (d.address.trim().length < 5) errors.address = "Alamat minimal 5 karakter.";
  if (!d.communicationPreference) errors.communicationPreference = "Pilih preferensi komunikasi.";
  if (d.emergencyContactName.trim().length < 2) errors.emergencyContactName = "Nama kontak darurat minimal 2 huruf.";
  if (d.emergencyContactRelationship.trim().length < 2) errors.emergencyContactRelationship = "Pilih hubungan, atau tulis di Lainnya.";
  if (d.emergencyContactPhone.trim().length < 8) errors.emergencyContactPhone = "Nomor HP minimal 8 digit.";
  return errors;
};

const isField = (value: string): value is Field => (FIELDS as string[]).includes(value);

const apiFieldErrors = (error: unknown): FieldErrors => {
  if (!(error instanceof ApiError)) return {};
  const errors: FieldErrors = {};
  for (const e of error.fieldErrors) {
    const name = e.path.split(".").pop() ?? "";
    if (isField(name) && !errors[name]) errors[name] = e.message;
  }
  return errors;
};

const draftFrom = (profile: ProfileView | null | undefined): Draft => ({
  address: profile?.address ?? "",
  communicationPreference: profile?.communicationPreference ?? null,
  emergencyContactName: profile?.emergencyContact?.name ?? "",
  emergencyContactRelationship: profile?.emergencyContact?.relationship ?? "",
  emergencyContactPhone: profile?.emergencyContact?.phone ?? "",
});

export function PassportDataForm() {
  const registration = useRegistration();
  const setRegistration = useSetRegistration();
  const [draft, setDraft] = useState<Draft>(() => draftFrom(registration.data));
  const [attempted, setAttempted] = useState(false);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const submit = useMutation({
    mutationFn: (communicationPreference: CommunicationPreference) => {
      const body: PassportDataRequest = {
        address: draft.address.trim(),
        communicationPreference,
        emergencyContactName: draft.emergencyContactName.trim(),
        emergencyContactRelationship: draft.emergencyContactRelationship.trim(),
        emergencyContactPhone: draft.emergencyContactPhone.trim(),
      };
      return api.member.v1.membership.savePassportData(body);
    },
    onSuccess: (profile) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRegistration(profile);
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const serverErrors = apiFieldErrors(submit.error);
  const errors: FieldErrors = { ...serverErrors, ...(attempted ? validate(draft) : {}) };
  const hasServerFieldErrors = Object.keys(serverErrors).length > 0;

  const onSubmit = () => {
    setAttempted(true);
    const preference = draft.communicationPreference;
    if (!preference || Object.keys(validate(draft)).length > 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    submit.mutate(preference);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <ScreenScroll testID="passport-data-form" hasTopBar>
        <Title subtitle="Data ini dicetak di Paspor Sehat Anda dan hanya digunakan untuk menghubungi Anda atau keluarga saat keadaan darurat.">
          Data diri & kontak darurat
        </Title>

        <TextField
          testID="passport-address"
          label="Alamat"
          placeholder="Nama jalan, nomor rumah, kelurahan, kota"
          multiline
          maxLength={500}
          autoComplete="street-address"
          textContentType="fullStreetAddress"
          value={draft.address}
          onChangeText={(v) => set("address", v)}
          error={errors.address}
        />

        <SectionLabel>Preferensi komunikasi</SectionLabel>
        <View style={{ gap: 12 }}>
          {COMMUNICATION_PREFERENCE_OPTIONS.map((option) => (
            <OptionRow
              key={option.value}
              testID={`communication-${option.value}`}
              label={option.label}
              selected={draft.communicationPreference === option.value}
              onPress={() => set("communicationPreference", option.value)}
            />
          ))}
        </View>
        {errors.communicationPreference && (
          <Text selectable style={{ color: brand.danger, fontSize: 15, lineHeight: 20 }}>
            {errors.communicationPreference}
          </Text>
        )}

        <SectionLabel>Kontak darurat</SectionLabel>
        <TextField
          testID="emergency-name"
          label="Nama"
          placeholder="Nama lengkap kontak darurat"
          maxLength={150}
          autoCapitalize="words"
          value={draft.emergencyContactName}
          onChangeText={(v) => set("emergencyContactName", v)}
          error={errors.emergencyContactName}
        />
        <ChoiceField
          testID="emergency-relationship"
          label="Hubungan"
          options={EMERGENCY_RELATIONSHIPS}
          value={draft.emergencyContactRelationship}
          onChange={(v) => set("emergencyContactRelationship", v)}
          otherLabel="Hubungan lainnya"
          otherPlaceholder="Contoh: Sepupu"
          maxLength={60}
          error={errors.emergencyContactRelationship}
        />
        <TextField
          testID="emergency-phone"
          label="Nomor HP"
          placeholder="0812 3456 7890"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          maxLength={20}
          value={draft.emergencyContactPhone}
          onChangeText={(v) => set("emergencyContactPhone", v)}
          error={errors.emergencyContactPhone}
        />

        {!hasServerFieldErrors && <InlineError error={submit.error} />}
        <Button testID="passport-data-submit" label="Simpan" loading={submit.isPending} onPress={onSubmit} />
      </ScreenScroll>
    </View>
  );
}
