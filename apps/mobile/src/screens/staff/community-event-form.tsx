import { PROGRAM_WEEKS } from "@repo/contracts";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Text, View } from "react-native";

import { Button } from "@/components/button";
import { SectionLabel } from "@/components/card";
import { Title, TopBar } from "@/components/header";
import { OptionRow } from "@/components/option-row";
import { PressableScale } from "@/components/pressable-scale";
import { ScheduleDatePicker } from "@/components/schedule";
import { ScreenScroll } from "@/components/screen";
import { InlineError } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useCommunityCache } from "@/hooks/community/use-community";
import { useHubs } from "@/hooks/hubs/use-hubs";
import { formatScheduleLong } from "@/lib/format";
import { useRole } from "@/lib/session";
import { brand, colors } from "@/theme/colors";
import { api } from "@/services";

const nextWeekAtNine = () => {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  date.setHours(9, 0, 0, 0);
  return date;
};

export function CommunityEventForm() {
  const { user } = useRole();
  const hubs = useHubs().data;
  const cache = useCommunityCache();
  const ownHubs = user?.hubIds ?? [];
  const hubOptions = (hubs ?? []).filter((h) => h.status === "AKTIF" && (!ownHubs.length || ownHubs.includes(h.id)));

  const [pickedHub, setPickedHub] = useState<string>();
  const [startsAt, setStartsAt] = useState(nextWeekAtNine);
  const [location, setLocation] = useState("");
  const [educationTopic, setEducationTopic] = useState("");
  const [exerciseFocus, setExerciseFocus] = useState("");
  const [repeatWeeks, setRepeatWeeks] = useState(PROGRAM_WEEKS);
  const [notes, setNotes] = useState("");
  const [attempted, setAttempted] = useState(false);

  const hubId = pickedHub ?? (ownHubs.length === 1 ? ownHubs[0] : undefined);
  const hub = hubs?.find((h) => h.id === hubId);
  const lastSession = new Date(startsAt.getTime() + (repeatWeeks - 1) * 7 * 86_400_000);

  const errors = {
    hub: !hubId ? "Pilih Hub tempat sesi berlangsung." : undefined,
    educationTopic: educationTopic.trim().length < 3 ? "Tulis topik edukasi, minimal 3 karakter." : undefined,
    exerciseFocus: exerciseFocus.trim().length < 3 ? "Tulis fokus latihan, minimal 3 karakter." : undefined,
    location: location.trim() && location.trim().length < 2 ? "Lokasi minimal 2 karakter." : undefined,
  };
  const shown = (key: keyof typeof errors) => (attempted ? errors[key] : undefined);

  const submit = useMutation({
    mutationFn: () =>
      api.member.v1.community.create({
        hubId,
        startsAt: startsAt.toISOString(),
        location: location.trim() || undefined,
        educationTopic: educationTopic.trim(),
        exerciseFocus: exerciseFocus.trim(),
        repeatWeeks,
        notes: notes.trim() || undefined,
      }),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache();
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  const onSubmit = () => {
    setAttempted(true);
    if (Object.values(errors).some(Boolean)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    submit.mutate();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <ScreenScroll testID="community-form" hasTopBar>
        <Title subtitle="2 jam di Hub: 1 jam edukasi, lalu 1 jam latihan bersama. Setiap member dengan program berjalan otomatis terdaftar dan mendapat notifikasi.">
          Buat sesi komunitas
        </Title>

        {ownHubs.length !== 1 && (
          <>
            <SectionLabel>Hub</SectionLabel>
            <View style={{ gap: 12 }}>
              {hubOptions.map((h) => (
                <OptionRow
                  key={h.id}
                  testID={`community-hub-${h.code}`}
                  label={h.name}
                  description={h.city}
                  selected={hubId === h.id}
                  onPress={() => setPickedHub(h.id)}
                />
              ))}
            </View>
            {shown("hub") && <Text style={{ color: brand.danger, fontSize: 13 }}>{shown("hub")}</Text>}
          </>
        )}

        <SectionLabel>Sesi pertama</SectionLabel>
        <ScheduleDatePicker testID="community-starts-at" value={startsAt} onChange={setStartsAt} />

        <SectionLabel>Ulangi tiap minggu</SectionLabel>
        <WeekStepper value={repeatWeeks} onChange={setRepeatWeeks} />
        <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 20 }}>
          {repeatWeeks === 1
            ? "Hanya satu sesi."
            : `Satu sesi per minggu pada hari dan jam yang sama, sampai ${formatScheduleLong(lastSession)}.`}
        </Text>

        <TextField
          testID="community-education-topic"
          label="Topik edukasi"
          placeholder="Contoh: Pola makan seimbang"
          maxLength={200}
          value={educationTopic}
          onChangeText={setEducationTopic}
          error={shown("educationTopic")}
        />
        <TextField
          testID="community-exercise-focus"
          label="Fokus latihan bersama"
          placeholder="Contoh: Senam kelompok dan peregangan"
          maxLength={200}
          value={exerciseFocus}
          onChangeText={setExerciseFocus}
          error={shown("exerciseFocus")}
        />
        <TextField
          testID="community-location"
          label="Lokasi (opsional)"
          placeholder={hub?.name ?? "Nama Hub"}
          hint="Kosongkan bila sesi di Hub."
          maxLength={200}
          value={location}
          onChangeText={setLocation}
          error={shown("location")}
        />
        <TextField
          testID="community-notes"
          label="Catatan (opsional)"
          placeholder="Contoh: bawa matras dan botol minum"
          multiline
          maxLength={1000}
          value={notes}
          onChangeText={setNotes}
        />

        <InlineError error={submit.error} />
        <Button
          testID="community-submit"
          label={repeatWeeks === 1 ? "Buat sesi" : `Buat ${repeatWeeks} sesi`}
          loading={submit.isPending}
          onPress={onSubmit}
        />
      </ScreenScroll>
    </View>
  );
}

function WeekStepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const step = (delta: number) => {
    const next = Math.min(PROGRAM_WEEKS, Math.max(1, value + delta));
    if (next !== value) {
      Haptics.selectionAsync();
      onChange(next);
    }
  };
  return (
    <View
      style={{
        minHeight: 60,
        borderRadius: 16,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: 8,
        flexDirection: "row",
        alignItems: "center",
      }}>
      <StepButton
        testID="community-weeks-minus"
        label="Kurangi satu minggu"
        icon="minus"
        disabled={value <= 1}
        onPress={() => step(-1)}
      />
      <Text
        testID="community-weeks"
        style={{ flex: 1, textAlign: "center", color: colors.label, fontSize: 17, fontWeight: "600", fontVariant: ["tabular-nums"] }}>
        {`${value} minggu`}
      </Text>
      <StepButton
        testID="community-weeks-plus"
        label="Tambah satu minggu"
        icon="plus"
        disabled={value >= PROGRAM_WEEKS}
        onPress={() => step(1)}
      />
    </View>
  );
}

function StepButton({
  icon,
  label,
  disabled,
  onPress,
  testID,
}: {
  icon: "plus" | "minus";
  label: string;
  disabled: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.fill,
        opacity: disabled ? 0.4 : 1,
      }}>
      <SymbolView
        name={{ ios: icon, android: icon === "plus" ? "add" : "remove", web: icon === "plus" ? "add" : "remove" }}
        tintColor={colors.label}
        size={16}
        weight="semibold"
      />
    </PressableScale>
  );
}
