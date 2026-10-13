import { DatePicker, Host } from "@expo/ui/swift-ui";
import { datePickerStyle, environment, tint } from "@expo/ui/swift-ui/modifiers";
import type { ReactNode } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { Button } from "@/components/button";
import { OptionRow } from "@/components/option-row";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useHubs } from "@/hooks/use-registration";
import { formatBirthDate, parseLocalDate, toIsoDate } from "@/lib/format";
import { SEX_OPTIONS } from "@/lib/labels";
import type { OnboardingDraft } from "@/stores/onboarding";
import { brand, colors } from "@/theme/colors";

import type { FieldErrors, StepKey } from "./validation";

export const STEP_COPY: Record<StepKey, { title: string; subtitle?: string }> = {
  name: { title: "Siapa nama lengkap Anda?", subtitle: "Tulis sesuai KTP atau paspor." },
  birthDate: { title: "Kapan tanggal lahir Anda?", subtitle: "Member ILCH minimal berusia 18 tahun." },
  sex: { title: "Apa jenis kelamin Anda?", subtitle: "Sesuai dokumen identitas Anda." },
  hub: { title: "Di Hub mana Anda ingin bergabung?", subtitle: "Admin Hub ini yang akan memverifikasi pendaftaran Anda." },
  phone: { title: "Berapa nomor HP Anda?", subtitle: "Nomor ini dipakai untuk masuk dan dihubungi oleh Hub." },
  password: { title: "Buat kata sandi", subtitle: "Setelah mendaftar, admin Hub akan memverifikasi data Anda." },
};

type StepProps = {
  draft: OnboardingDraft;
  update: (patch: Partial<OnboardingDraft>) => void;
  errors: FieldErrors;
  onSubmitEditing: () => void;
};

export function NameStep({ draft, update, errors, onSubmitEditing }: StepProps) {
  return (
    <TextField
      testID="onboarding-fullName"
      label="Nama lengkap"
      placeholder="Nama lengkap"
      autoFocus
      autoCapitalize="words"
      autoComplete="name"
      textContentType="name"
      returnKeyType="next"
      value={draft.fullName}
      onChangeText={(fullName) => update({ fullName })}
      onSubmitEditing={onSubmitEditing}
      error={errors.fullName}
    />
  );
}

const yearsAgo = (years: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  return d;
};

export function BirthDateStep({ draft, update, errors }: StepProps) {
  const selected = draft.birthDate ? parseLocalDate(draft.birthDate) : yearsAgo(40);
  return (
    <View style={{ gap: 12 }}>
      <View
        testID="dob-value"
        style={{
          minHeight: 60,
          borderRadius: 16,
          borderCurve: "continuous",
          borderWidth: draft.birthDate ? 1.5 : 1,
          borderColor: errors.birthDate ? brand.danger : draft.birthDate ? brand.primary : colors.border,
          backgroundColor: draft.birthDate ? brand.primaryTint : colors.card,
          paddingHorizontal: 20,
          justifyContent: "center",
        }}>
        <Text style={{ color: draft.birthDate ? colors.label : colors.tertiaryLabel, fontSize: 17 }}>
          {draft.birthDate ? formatBirthDate(draft.birthDate) : "Pilih tanggal di kalender"}
        </Text>
      </View>
      <Host matchContents={{ vertical: true }} style={{ alignSelf: "stretch" }}>
        <DatePicker
          testID="dob-calendar"
          selection={selected}
          range={{ start: new Date(1900, 0, 1), end: yearsAgo(18) }}
          displayedComponents={["date"]}
          onDateChange={(date) => update({ birthDate: toIsoDate(date) })}
          modifiers={[datePickerStyle("graphical"), environment("locale", "id_ID"), tint(brand.primary)]}
        />
      </Host>
      {errors.birthDate ? (
        <Text selectable style={{ color: brand.danger, fontSize: 15, lineHeight: 20 }}>
          {errors.birthDate}
        </Text>
      ) : (
        <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 20 }}>
          Ketuk bulan dan tahun di atas kalender untuk berpindah tahun dengan cepat.
        </Text>
      )}
    </View>
  );
}

export function SexStep({ draft, update, errors }: StepProps) {
  return (
    <View style={{ gap: 12 }}>
      {SEX_OPTIONS.map((o) => (
        <OptionRow
          key={o.value}
          testID={`sex-${o.value}`}
          label={o.label}
          selected={draft.sex === o.value}
          onPress={() => update({ sex: o.value })}
        />
      ))}
      {errors.sex && <Text style={{ color: brand.danger, fontSize: 15 }}>{errors.sex}</Text>}
    </View>
  );
}

export function HubStep({ draft, update, errors }: StepProps) {
  const hubs = useHubs();
  if (!hubs.data) {
    if (hubs.error) {
      return (
        <View style={{ gap: 16 }}>
          <InlineError error={hubs.error} />
          <Button label="Muat ulang daftar Hub" variant="secondary" onPress={() => hubs.refetch()} />
        </View>
      );
    }
    return <ActivityIndicator color={brand.primary} style={{ alignSelf: "flex-start" }} />;
  }
  return (
    <View style={{ gap: 12 }}>
      {hubs.data.map((h) => (
        <OptionRow
          key={h.id}
          testID={`hub-${h.code}`}
          label={h.name}
          description={[h.city, h.address].filter(Boolean).join(" · ") || null}
          selected={draft.hubId === h.id}
          onPress={() => update({ hubId: h.id })}
        />
      ))}
      {errors.hubId && <Text style={{ color: brand.danger, fontSize: 15 }}>{errors.hubId}</Text>}
    </View>
  );
}

export function PhoneStep({ draft, update, errors, onSubmitEditing }: StepProps) {
  return (
    <View style={{ gap: 24 }}>
      <TextField
        testID="onboarding-phone"
        label="Nomor HP"
        placeholder="0812 3456 7890"
        autoFocus
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        value={draft.phone}
        onChangeText={(phone) => update({ phone })}
        error={errors.phone}
      />
      <TextField
        testID="onboarding-email"
        label="Email (opsional)"
        placeholder="nama@contoh.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        value={draft.email}
        onChangeText={(value) => update({ email: value })}
        onSubmitEditing={onSubmitEditing}
        error={errors.email}
      />
    </View>
  );
}

export function PasswordStep({ draft, update, errors, onSubmitEditing }: StepProps) {
  return (
    <TextField
      testID="onboarding-password"
      label="Kata sandi"
      hint="Minimal 10 karakter, tidak memuat nomor HP Anda."
      autoFocus
      secureTextEntry
      textContentType="password"
      returnKeyType="done"
      value={draft.password}
      onChangeText={(password) => update({ password })}
      onSubmitEditing={onSubmitEditing}
      error={errors.password}
    />
  );
}

export const STEP_COMPONENT: Record<StepKey, (props: StepProps) => ReactNode> = {
  name: NameStep,
  birthDate: BirthDateStep,
  sex: SexStep,
  hub: HubStep,
  phone: PhoneStep,
  password: PasswordStep,
};
