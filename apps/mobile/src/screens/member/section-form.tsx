import type { EditableSection, RegistrationView } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView } from "react-native";

import { Button } from "@/components/button";
import { ChoiceField } from "@/components/choice-field";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useHubs, useRegistration, useSetRegistration } from "@/hooks/use-registration";
import { api } from "@/lib/api";
import { CHANNEL_OPTIONS, IDENTITY_OPTIONS, REFERRAL_OPTIONS, SEX_OPTIONS } from "@/lib/labels";
import { colors } from "@/theme/colors";

export const SECTION_TITLES: Record<EditableSection, string> = {
  hub: "Hub",
  identity: "Data diri & identitas",
  contact: "Kontak",
  address: "Alamat",
  interest: "Minat & referral",
  preferences: "Preferensi komunikasi",
  "community-origin": "Asal komunitas",
};

type Field =
  | {
      name: string;
      label: string;
      kind: "text";
      optional?: boolean;
      placeholder?: string;
      hint?: string;
      keyboardType?: "default" | "phone-pad" | "email-address" | "number-pad" | "numbers-and-punctuation";
      autoCapitalize?: "none" | "words" | "sentences";
    }
  | { name: string; label: string; kind: "choice"; optional?: boolean; options: { value: string; label: string }[] };

const fieldsFor = (section: EditableSection, hubOptions: { value: string; label: string }[]): Field[] => {
  switch (section) {
    case "hub":
      return [{ name: "hubId", label: "Hub tempat Anda bergabung", kind: "choice", options: hubOptions }];
    case "identity":
      return [
        { name: "fullName", label: "Nama lengkap (sesuai identitas)", kind: "text", autoCapitalize: "words" },
        { name: "nickname", label: "Nama panggilan", kind: "text", optional: true, autoCapitalize: "words" },
        {
          name: "birthDate",
          label: "Tanggal lahir",
          kind: "text",
          placeholder: "1980-05-17",
          hint: "Format TTTT-BB-HH",
          keyboardType: "numbers-and-punctuation",
        },
        { name: "sex", label: "Jenis kelamin", kind: "choice", options: SEX_OPTIONS },
        { name: "identityType", label: "Jenis identitas", kind: "choice", options: IDENTITY_OPTIONS },
        { name: "identityNumber", label: "Nomor identitas", kind: "text", keyboardType: "number-pad" },
      ];
    case "contact":
      return [
        { name: "phone", label: "Nomor telepon", kind: "text", keyboardType: "phone-pad" },
        { name: "email", label: "Email", kind: "text", optional: true, keyboardType: "email-address", autoCapitalize: "none" },
      ];
    case "address":
      return [
        { name: "address", label: "Alamat", kind: "text", placeholder: "Jl. Kenanga No. 10, RT 01/RW 02" },
        { name: "city", label: "Kota / kabupaten", kind: "text", autoCapitalize: "words" },
        { name: "province", label: "Provinsi", kind: "text", autoCapitalize: "words" },
        { name: "postalCode", label: "Kode pos", kind: "text", optional: true, keyboardType: "number-pad" },
      ];
    case "interest":
      return [
        {
          name: "interestedPackage",
          label: "Program / paket yang diminati",
          kind: "text",
          optional: true,
          placeholder: "Program Sehat Metabolisme 12 Minggu",
        },
        { name: "referralSource", label: "Mengetahui ILCH dari", kind: "choice", options: REFERRAL_OPTIONS },
        { name: "referrerName", label: "Nama pemberi referensi", kind: "text", optional: true, autoCapitalize: "words" },
      ];
    case "preferences":
      return [
        { name: "preferredChannel", label: "Kanal komunikasi utama", kind: "choice", options: CHANNEL_OPTIONS },
        { name: "preferredContactTime", label: "Waktu terbaik dihubungi", kind: "text", optional: true, placeholder: "Pagi, 08.00–10.00" },
        { name: "accessibilityNeeds", label: "Kebutuhan aksesibilitas", kind: "text", optional: true },
      ];
    case "community-origin":
      return [
        { name: "communityOrInstitution", label: "Komunitas / instansi asal", kind: "text", optional: true },
        { name: "coordinator", label: "Koordinator", kind: "text", optional: true, autoCapitalize: "words" },
        { name: "otherCommunities", label: "Komunitas lain yang diikuti", kind: "text", optional: true },
      ];
  }
};

const initialValues = (section: EditableSection, v: RegistrationView): Record<string, string> => {
  const s = v.sections;
  const strip = (o: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(o).filter(([, x]) => typeof x === "string" && x !== "")) as Record<string, string>;
  switch (section) {
    case "hub":
      return v.hubId ? { hubId: v.hubId } : {};
    case "identity":
      return strip({ ...s.identity, identityNumberMasked: undefined });
    case "contact":
      return strip({ phone: s.contact.phone, email: s.contact.email });
    case "address":
      return strip(s.address);
    case "interest":
      return strip(s.interest);
    case "preferences":
      return strip(s.preferences);
    case "community-origin":
      return strip(s.communityOrigin);
  }
};

export function SectionForm({ section }: { section: EditableSection }) {
  const registration = useRegistration();
  const hubs = useHubs();
  const setRegistration = useSetRegistration();
  const v = registration.data;
  const [values, setValues] = useState<Record<string, string> | null>(null);

  const save = useMutation({
    mutationFn: (body: Record<string, string>) =>
      api.put<RegistrationView>(`/v1/me/registration/sections/${section}`, body, { ifMatch: v?.version }),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRegistration(view);
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  if (!v) {
    if (registration.error) return <ErrorState error={registration.error} onRetry={() => registration.refetch()} />;
    return <LoadingState />;
  }
  if (section === "hub" && !hubs.data) return hubs.error ? <ErrorState error={hubs.error} onRetry={() => hubs.refetch()} /> : <LoadingState />;

  const current = values ?? initialValues(section, v);
  const fields = fieldsFor(
    section,
    (hubs.data ?? []).map((h) => ({ value: h.id, label: h.name })),
  );
  const set = (name: string, value: string) => setValues({ ...current, [name]: value });
  const complete = fields.every((f) => f.optional || current[f.name]?.trim());

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 140 }}>
      {fields.map((f) =>
        f.kind === "choice" ? (
          <ChoiceField
            key={f.name}
            testID={`field-${f.name}`}
            label={f.label}
            value={current[f.name]}
            options={f.options}
            onChange={(value) => set(f.name, value)}
          />
        ) : (
          <TextField
            key={f.name}
            testID={`field-${f.name}`}
            label={f.optional ? `${f.label} (opsional)` : f.label}
            placeholder={f.placeholder}
            hint={
              f.name === "identityNumber" && v.sections.identity.identityNumberMasked
                ? `Tersimpan: ${v.sections.identity.identityNumberMasked}. Isi ulang untuk menyimpan perubahan.`
                : f.hint
            }
            keyboardType={f.keyboardType}
            autoCapitalize={f.autoCapitalize ?? "sentences"}
            autoCorrect={false}
            value={current[f.name] ?? ""}
            onChangeText={(t) => set(f.name, t)}
          />
        ),
      )}
      <InlineError error={save.error} />
      <Button
        testID="section-save"
        label="Simpan"
        loading={save.isPending}
        disabled={!complete}
        onPress={() =>
          save.mutate(Object.fromEntries(Object.entries(current).filter(([, x]) => x.trim() !== "")))
        }
      />
    </ScrollView>
  );
}
