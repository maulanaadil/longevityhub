import {
  MEAL_TIMES,
  PROGRAM_EXERCISES,
  PROGRAM_NUTRITION_MAX,
  PROGRAM_OPTIONS,
  PROGRAM_SUGGESTIONS,
  ProgramContent,
  type MealTime,
  type ProgramDetailView,
} from "@repo/contracts";
import { ChoiceField } from "@repo/ui/native";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState, type ReactNode } from "react";
import { Text, View } from "react-native";

import { Button } from "@/components/button";
import { Title, TopBar } from "@/components/header";
import type { Symbol } from "@/components/list";
import { PressableScale } from "@/components/pressable-scale";
import { ScreenScroll } from "@/components/screen";
import { ErrorState, InlineError, LoadingState } from "@/components/states";
import { TextField } from "@/components/text-field";
import { useProgramCache, useProgramDetail } from "@/hooks/program/use-program";
import { exerciseIcon } from "@/lib/exercise-icon";
import { MEAL_TIME_LABEL } from "@/lib/labels";
import { brand, colors, type } from "@/theme/colors";
import { api } from "@/services";

type ExerciseDraft = { name: string; amount: string; unit: string; frequency: string; notes: string };
type NutritionDraft = { name: string; timing: string; amount: string; unit: string };
type Draft = {
  exercises: ExerciseDraft[];
  meals: Record<MealTime, string>;
  mealUnit: string;
  mealNotes: string;
  nutrition: NutritionDraft[];
  notes: string;
};

const text = (n: number) => String(n).replace(".", ",");
const number = (value: string) => Number(value.trim().replace(",", "."));
const ADD_ICON: Symbol = { ios: "plus", android: "add", web: "add" };
const NUTRITION_ICON: Symbol = { ios: "pills", android: "medication", web: "medication" };

const draftFrom = (program: ProgramDetailView): Draft => {
  const content = program.versions[0]?.content;
  if (!content)
    return {
      exercises: [],
      meals: { PAGI: "", SIANG: "", MALAM: "" },
      mealUnit: "",
      mealNotes: "",
      nutrition: [],
      notes: "",
    };
  return {
    exercises: content.exercises.map((e) => ({
      name: e.name,
      amount: text(e.amount),
      unit: e.unit,
      frequency: e.frequency ?? "",
      notes: e.notes ?? "",
    })),
    meals: Object.fromEntries(
      MEAL_TIMES.map((t) => {
        const portion = content.mealPattern.portions[t];
        return [t, portion ? text(portion.amount) : ""];
      }),
    ) as Record<MealTime, string>,
    mealUnit: MEAL_TIMES.map((t) => content.mealPattern.portions[t]?.unit).find(Boolean) ?? "",
    mealNotes: content.mealPattern.notes ?? "",
    nutrition: content.nutrition.map((n) => ({ ...n, amount: text(n.amount) })),
    notes: content.notes ?? "",
  };
};

const optional = (value: string) => (value.trim() ? value.trim() : undefined);

const toContent = (d: Draft) => ({
  exercises: d.exercises.map((e) => ({
    name: e.name.trim(),
    amount: number(e.amount),
    unit: e.unit.trim(),
    frequency: optional(e.frequency),
    notes: optional(e.notes),
  })),
  mealPattern: {
    portions: Object.fromEntries(
      MEAL_TIMES.filter((t) => d.meals[t].trim()).map((t) => [t, { amount: number(d.meals[t]), unit: d.mealUnit.trim() }]),
    ) as Partial<Record<MealTime, { amount: number; unit: string }>>,
    notes: optional(d.mealNotes),
  },
  nutrition: d.nutrition.map((n) => ({
    name: n.name.trim(),
    timing: n.timing.trim(),
    amount: number(n.amount),
    unit: n.unit.trim(),
  })),
  notes: optional(d.notes),
});

const filled = (amount: string) => amount.trim() !== "" && number(amount) > 0;

const problem = (d: Draft) => {
  if (d.exercises.length < PROGRAM_EXERCISES.min)
    return `Tambahkan ${PROGRAM_EXERCISES.min - d.exercises.length} latihan lagi. Minimal ${PROGRAM_EXERCISES.min} latihan.`;
  if (d.exercises.some((e) => e.name.trim().length < 2 || !filled(e.amount) || !e.unit.trim()))
    return "Lengkapi nama, jumlah, dan satuan setiap latihan.";
  const meals = MEAL_TIMES.filter((t) => d.meals[t].trim());
  if (meals.some((t) => !filled(d.meals[t]))) return "Porsi makan harus berupa angka lebih dari 0, atau kosongkan.";
  if (meals.length > 0 && !d.mealUnit.trim()) return "Isi satuan porsi makan.";
  if (d.nutrition.some((n) => n.name.trim().length < 2 || n.timing.trim().length < 2 || !filled(n.amount) || !n.unit.trim()))
    return "Lengkapi setiap nutrisi khusus, atau hapus barisnya.";
  if (!ProgramContent.safeParse(toContent(d)).success) return "Periksa kembali isian program.";
  return null;
};

export function ProgramBuilder({ programId }: { programId: string }) {
  const detail = useProgramDetail(programId);
  if (!detail.data)
    return detail.error ? <ErrorState error={detail.error} onRetry={() => detail.refetch()} /> : <LoadingState />;
  return <BuilderForm program={detail.data} />;
}

function BuilderForm({ program }: { program: ProgramDetailView }) {
  const [draft, setDraft] = useState(() => draftFrom(program));
  const cache = useProgramCache();
  const revising = program.versions.length > 0;
  const rejection = program.status === "PERLU_REVISI" ? program.versions[0]?.decision?.reason : null;

  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setExercise = (i: number, patch: Partial<ExerciseDraft>) =>
    update({ exercises: draft.exercises.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
  const setNutrition = (i: number, patch: Partial<NutritionDraft>) =>
    update({ nutrition: draft.nutrition.map((n, j) => (j === i ? { ...n, ...patch } : n)) });

  const exercisesFull = draft.exercises.length >= PROGRAM_EXERCISES.max;
  const nutritionFull = draft.nutrition.length >= PROGRAM_NUTRITION_MAX;
  const addExercise = (name = "", unit = "") =>
    !exercisesFull && update({ exercises: [...draft.exercises, { name, amount: "", unit, frequency: "", notes: "" }] });
  const addNutrition = (n: Omit<NutritionDraft, "amount"> & { amount?: string }) =>
    !nutritionFull && update({ nutrition: [...draft.nutrition, { amount: "1", ...n }] });

  const usedExercises = new Set(draft.exercises.map((e) => e.name.trim().toLowerCase()));
  const usedNutrition = new Set(draft.nutrition.map((n) => `${n.name}|${n.timing}`.toLowerCase()));
  const issue = problem(draft);

  const submit = useMutation({
    mutationFn: () => api.member.v1.program.submitVersion(program.programId, ProgramContent.parse(toContent(draft))),
    onSuccess: (view) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      cache(view);
      router.back();
    },
    onError: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar onBack={() => router.back()} />
      <ScreenScroll testID="program-builder" hasTopBar contentGap={8}>
        <Title subtitle={`${program.profile.fullName} · 12 minggu`}>{revising ? "Revisi program" : "Susun program"}</Title>
        {rejection && (
          <View
            testID="builder-rejection"
            style={{ backgroundColor: brand.warningTint, borderRadius: 16, borderCurve: "continuous", padding: 16, gap: 4 }}>
            <Text style={{ color: brand.warning, fontSize: 13, fontWeight: "600" }}>Alasan member</Text>
            <Text selectable style={{ color: colors.label, fontSize: 15, lineHeight: 21 }}>{`“${rejection}”`}</Text>
          </View>
        )}

        <Section
          title="Latihan"
          caption={`${draft.exercises.length} dari ${PROGRAM_EXERCISES.max} · minimal ${PROGRAM_EXERCISES.min}, maksimal ${PROGRAM_EXERCISES.max} latihan`}>
          {draft.exercises.map((e, i) => (
            <RowCard
              key={i}
              title={`Latihan ${i + 1}`}
              removeLabel={`Hapus latihan ${i + 1}`}
              testID={`exercise-${i}`}
              onRemove={() => update({ exercises: draft.exercises.filter((_, j) => j !== i) })}>
              <TextField
                testID={`exercise-${i}-name`}
                label="Nama latihan"
                placeholder="Contoh: Jalan kaki"
                maxLength={80}
                value={e.name}
                onChangeText={(name) => setExercise(i, { name })}
              />
              <AmountUnit
                testID={`exercise-${i}`}
                amount={e.amount}
                unit={e.unit}
                units={PROGRAM_OPTIONS.exerciseUnits}
                unitPlaceholder="Contoh: putaran"
                onAmount={(amount) => setExercise(i, { amount })}
                onUnit={(unit) => setExercise(i, { unit })}
              />
              <ChoiceField
                testID={`exercise-${i}-frequency`}
                label="Frekuensi (opsional)"
                options={PROGRAM_OPTIONS.frequencies}
                value={e.frequency}
                onChange={(frequency) => setExercise(i, { frequency })}
                otherLabel="Frekuensi lainnya"
                otherPlaceholder="Contoh: setiap pagi dan sore"
                maxLength={60}
                clearable
              />
            </RowCard>
          ))}
          {!exercisesFull && (
            <SuggestionGrid
              label="Tambah dari baseline"
              customLabel="Tambah latihan lain"
              customTestID="exercise-add"
              onCustom={() => addExercise()}>
              {PROGRAM_SUGGESTIONS.exercises
                .filter((s) => !usedExercises.has(s.name.toLowerCase()))
                .map((s) => (
                  <AddOption
                    key={s.name}
                    testID={`exercise-suggest-${s.name}`}
                    icon={exerciseIcon(s.name)}
                    label={s.name}
                    onPress={() => addExercise(s.name, s.unit)}
                  />
                ))}
            </SuggestionGrid>
          )}
        </Section>

        <Section title="Pola makan" caption="Opsional · isi hanya waktu makan yang perlu diatur untuk member ini">
          {MEAL_TIMES.map((t) => (
            <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Text style={{ width: 64, color: colors.label, fontSize: 17, fontWeight: "500" }}>{MEAL_TIME_LABEL[t]}</Text>
              <View style={{ flex: 1 }}>
                <TextField
                  testID={`meal-${t}`}
                  accessibilityLabel={`Porsi makan ${MEAL_TIME_LABEL[t].toLowerCase()}`}
                  placeholder="Tidak diatur"
                  keyboardType="decimal-pad"
                  value={draft.meals[t]}
                  onChangeText={(v) => update({ meals: { ...draft.meals, [t]: v } })}
                />
              </View>
            </View>
          ))}
          <ChoiceField
            testID="meal-unit"
            label="Satuan porsi"
            options={PROGRAM_OPTIONS.mealUnits}
            value={draft.mealUnit}
            onChange={(mealUnit) => update({ mealUnit })}
            otherLabel="Satuan porsi lainnya"
            otherPlaceholder="Contoh: mangkuk"
            maxLength={40}
            clearable
          />
          <TextField
            testID="meal-notes"
            label="Catatan pola makan (opsional)"
            placeholder="Contoh: perbanyak sayur, kurangi gorengan"
            multiline
            maxLength={500}
            value={draft.mealNotes}
            onChangeText={(mealNotes) => update({ mealNotes })}
          />
        </Section>

        <Section title="Nutrisi khusus" caption={`Opsional · maksimal ${PROGRAM_NUTRITION_MAX} item`}>
          {draft.nutrition.map((n, i) => (
            <RowCard
              key={i}
              title={n.name.trim() || `Nutrisi ${i + 1}`}
              removeLabel={`Hapus nutrisi ${i + 1}`}
              testID={`nutrition-${i}`}
              onRemove={() => update({ nutrition: draft.nutrition.filter((_, j) => j !== i) })}>
              <TextField
                testID={`nutrition-${i}-name`}
                label="Nama"
                placeholder="Contoh: Tablet Energi"
                maxLength={80}
                value={n.name}
                onChangeText={(name) => setNutrition(i, { name })}
              />
              <ChoiceField
                testID={`nutrition-${i}-timing`}
                label="Waktu"
                options={PROGRAM_OPTIONS.nutritionTimings}
                value={n.timing}
                onChange={(timing) => setNutrition(i, { timing })}
                otherLabel="Waktu lainnya"
                otherPlaceholder="Contoh: saat bangun tidur"
                maxLength={60}
              />
              <AmountUnit
                testID={`nutrition-${i}`}
                amount={n.amount}
                unit={n.unit}
                units={PROGRAM_OPTIONS.nutritionUnits}
                unitPlaceholder="Contoh: tetes"
                onAmount={(amount) => setNutrition(i, { amount })}
                onUnit={(unit) => setNutrition(i, { unit })}
              />
            </RowCard>
          ))}
          {!nutritionFull && (
            <SuggestionGrid
              label="Tambah nutrisi"
              customLabel="Tambah nutrisi lain"
              customTestID="nutrition-add"
              onCustom={() => addNutrition({ name: "", timing: "", unit: "kali", amount: "" })}>
              {PROGRAM_SUGGESTIONS.nutrition
                .filter((s) => !usedNutrition.has(`${s.name}|${s.timing}`.toLowerCase()))
                .map((s) => (
                  <AddOption
                    key={`${s.name}-${s.timing}`}
                    testID={`nutrition-suggest-${s.name}-${s.timing}`}
                    icon={NUTRITION_ICON}
                    label={`${s.name}, ${s.timing.toLowerCase()}`}
                    onPress={() => addNutrition({ name: s.name, timing: s.timing, unit: s.unit })}
                  />
                ))}
            </SuggestionGrid>
          )}
        </Section>

        <Section title="Catatan untuk member (opsional)">
          <TextField
            testID="program-notes"
            placeholder="Contoh: hentikan latihan bila pusing atau nyeri dada"
            accessibilityLabel="Catatan untuk member"
            multiline
            maxLength={1000}
            value={draft.notes}
            onChangeText={(notes) => update({ notes })}
          />
        </Section>

        <InlineError error={submit.error} />
        <View style={{ gap: 10 }}>
          <Button
            testID="program-submit"
            label={revising ? "Kirim revisi ke member" : "Kirim ke member"}
            loading={submit.isPending}
            disabled={!!issue}
            onPress={() => submit.mutate()}
          />
          <Text testID="program-submit-hint" style={{ color: colors.secondaryLabel, fontSize: 13, lineHeight: 18, textAlign: "center" }}>
            {issue ?? "Member meninjau program ini di aplikasi, lalu menyetujuinya atau meminta revisi dengan alasan."}
          </Text>
        </View>
      </ScreenScroll>
    </View>
  );
}

function Section({ title, caption, children }: { title: string; caption?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 12, marginTop: 8 }}>
      <View style={{ gap: 2 }}>
        <Text accessibilityRole="header" style={type.section}>
          {title}
        </Text>
        {caption ? <Text style={type.caption}>{caption}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function RowCard({
  title,
  removeLabel,
  onRemove,
  testID,
  children,
}: {
  title: string;
  removeLabel: string;
  onRemove: () => void;
  testID: string;
  children: ReactNode;
}) {
  return (
    <View
      testID={testID}
      style={{ backgroundColor: colors.surface, borderRadius: 20, borderCurve: "continuous", padding: 16, gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text numberOfLines={1} style={{ flex: 1, color: colors.label, fontSize: 16, fontWeight: "600" }}>
          {title}
        </Text>
        <PressableScale
          testID={`${testID}-remove`}
          accessibilityRole="button"
          accessibilityLabel={removeLabel}
          hitSlop={8}
          onPress={onRemove}
          style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" }}>
          <SymbolView
            name={{ ios: "minus.circle.fill", android: "remove_circle", web: "remove_circle" }}
            tintColor={brand.danger}
            size={22}
          />
        </PressableScale>
      </View>
      {children}
    </View>
  );
}

function AmountUnit({
  testID,
  amount,
  unit,
  units,
  unitPlaceholder,
  onAmount,
  onUnit,
}: {
  testID: string;
  amount: string;
  unit: string;
  units: readonly string[];
  unitPlaceholder: string;
  onAmount: (v: string) => void;
  onUnit: (v: string) => void;
}) {
  return (
    <>
      <TextField
        testID={`${testID}-amount`}
        label="Jumlah"
        placeholder="10"
        keyboardType="decimal-pad"
        value={amount}
        onChangeText={onAmount}
      />
      <ChoiceField
        testID={`${testID}-unit`}
        label="Satuan"
        options={units}
        value={unit}
        onChange={onUnit}
        otherLabel="Satuan lainnya"
        otherPlaceholder={unitPlaceholder}
        maxLength={40}
      />
    </>
  );
}

/** Chips share each row and the last one stretches, so an odd count never leaves a gap. */
function SuggestionGrid({
  label,
  children,
  customLabel,
  customTestID,
  onCustom,
}: {
  label: string;
  children: ReactNode[];
  customLabel: string;
  customTestID: string;
  onCustom: () => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      {children.length > 0 && (
        <>
          <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontWeight: "500" }}>{label}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>
        </>
      )}
      <PressableScale
        testID={customTestID}
        accessibilityRole="button"
        accessibilityLabel={customLabel}
        onPress={onCustom}
        style={{
          minHeight: 48,
          borderRadius: 14,
          borderCurve: "continuous",
          borderWidth: 1,
          borderStyle: "dashed",
          borderColor: brand.primary,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
        }}>
        <SymbolView name={ADD_ICON} tintColor={brand.primary} size={16} weight="semibold" />
        <Text style={{ color: brand.primary, fontSize: 15, fontWeight: "600" }}>{customLabel}</Text>
      </PressableScale>
    </View>
  );
}

function AddOption({ label, icon, onPress, testID }: { label: string; icon: Symbol; onPress: () => void; testID?: string }) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`Tambah ${label}`}
      onPress={onPress}
      containerStyle={{ flexGrow: 1, flexBasis: "40%" }}
      style={{
        minHeight: 52,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 14,
        borderCurve: "continuous",
        backgroundColor: brand.primaryTint,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
      }}>
      <SymbolView name={icon} tintColor={brand.primary} size={18} weight="semibold" />
      <Text style={{ flex: 1, color: brand.primary, fontSize: 14, lineHeight: 18, fontWeight: "600" }}>
        {label}
      </Text>
    </PressableScale>
  );
}
