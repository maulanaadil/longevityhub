import {
  MEAL_FOODS_MAX,
  MEAL_TIMES,
  MEAL_WATER_MAX_LITRES,
  PROGRAM_EXERCISES,
  ProgramContent,
  type MealTime,
} from "@repo/contracts";

export type ExerciseDraft = {
  name: string;
  amount: string;
  unit: string;
  frequency: string;
  notes: string;
};
export type NutritionDraft = {
  name: string;
  timing: string;
  amount: string;
  unit: string;
};
export type FoodDraft = { name: string; amount: string; unit: string };
export type MealDraft = { foods: FoodDraft[]; water: string };
export type Draft = {
  exercises: ExerciseDraft[];
  meals: Record<MealTime, MealDraft>;
  mealNotes: string;
  nutrition: NutritionDraft[];
  notes: string;
};

export const text = (n: number) => String(n).replace(".", ",");
export const number = (value: string) => Number(value.trim().replace(",", "."));
const optional = (value: string) => (value.trim() ? value.trim() : undefined);
const filled = (value: string) => value.trim() !== "" && number(value) > 0;

export const emptyFood = (): FoodDraft => ({ name: "", amount: "", unit: "" });
const emptyMeals = (): Record<MealTime, MealDraft> => ({
  PAGI: { foods: [], water: "" },
  SIANG: { foods: [], water: "" },
  MALAM: { foods: [], water: "" },
});

export const draftFrom = (content: ProgramContent | undefined): Draft => {
  if (!content)
    return {
      exercises: [],
      meals: emptyMeals(),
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
        const foods = (portion?.foods ?? []).map((f) => ({
          name: f.name,
          amount: f.amount === undefined ? "" : text(f.amount),
          unit: f.unit ?? "",
        }));
        /** Older versions hold one unnamed portion; keep it as a row so a revision cannot drop it. */
        if (!foods.length && portion?.amount !== undefined)
          foods.push({
            name: "",
            amount: text(portion.amount),
            unit: portion.unit ?? "",
          });
        return [
          t,
          {
            foods,
            water:
              portion?.waterLitres === undefined
                ? ""
                : text(portion.waterLitres),
          },
        ];
      }),
    ) as Record<MealTime, MealDraft>,
    mealNotes: content.mealPattern.notes ?? "",
    nutrition: content.nutrition.map((n) => ({ ...n, amount: text(n.amount) })),
    notes: content.notes ?? "",
  };
};

const mealFoods = (meal: MealDraft) =>
  meal.foods
    .filter((f) => f.name.trim() || f.amount.trim() || f.unit.trim())
    .map((f) => ({
      name: f.name.trim(),
      ...(f.amount.trim()
        ? { amount: number(f.amount), unit: f.unit.trim() }
        : {}),
    }));

export const setMeals = (meal: MealDraft) =>
  mealFoods(meal).length > 0 || meal.water.trim() !== "";

export const toContent = (d: Draft) => ({
  exercises: d.exercises.map((e) => ({
    name: e.name.trim(),
    amount: number(e.amount),
    unit: e.unit.trim(),
    frequency: optional(e.frequency),
    notes: optional(e.notes),
  })),
  mealPattern: {
    portions: Object.fromEntries(
      MEAL_TIMES.filter((t) => setMeals(d.meals[t])).map((t) => {
        const foods = mealFoods(d.meals[t]);
        return [
          t,
          {
            ...(foods.length ? { foods } : {}),
            ...(d.meals[t].water.trim()
              ? { waterLitres: number(d.meals[t].water) }
              : {}),
          },
        ];
      }),
    ),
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

export const problem = (d: Draft) => {
  if (d.exercises.length < PROGRAM_EXERCISES.min)
    return `Tambahkan ${PROGRAM_EXERCISES.min - d.exercises.length} latihan lagi. Minimal ${PROGRAM_EXERCISES.min} latihan.`;
  if (
    d.exercises.some(
      (e) => e.name.trim().length < 2 || !filled(e.amount) || !e.unit.trim(),
    )
  )
    return "Lengkapi nama, jumlah, dan satuan setiap latihan.";
  for (const t of MEAL_TIMES) {
    const meal = d.meals[t];
    const rows = meal.foods.filter(
      (f) => f.name.trim() || f.amount.trim() || f.unit.trim(),
    );
    if (rows.length > MEAL_FOODS_MAX)
      return `Maksimal ${MEAL_FOODS_MAX} makanan per waktu makan.`;
    if (rows.some((f) => f.name.trim().length < 2))
      return "Lengkapi nama setiap makanan, atau hapus barisnya.";
    if (rows.some((f) => f.amount.trim() && (!filled(f.amount) || !f.unit.trim())))
      return "Jumlah makanan harus lebih dari 0 dan punya satuan.";
    if (meal.water.trim() && !filled(meal.water))
      return "Air harus berupa angka lebih dari 0, atau kosongkan.";
    if (meal.water.trim() && number(meal.water) > MEAL_WATER_MAX_LITRES)
      return `Air maksimal ${MEAL_WATER_MAX_LITRES} liter per waktu makan.`;
  }
  if (
    d.nutrition.some(
      (n) =>
        n.name.trim().length < 2 ||
        n.timing.trim().length < 2 ||
        !filled(n.amount) ||
        !n.unit.trim(),
    )
  )
    return "Lengkapi setiap nutrisi khusus, atau hapus barisnya.";
  if (!ProgramContent.safeParse(toContent(d)).success)
    return "Periksa kembali isian program.";
  return null;
};
