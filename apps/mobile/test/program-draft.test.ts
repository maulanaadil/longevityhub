import { ProgramContent, type ProgramContent as Content } from "@repo/contracts";
import { describe, expect, it } from "vitest";

import { draftFrom, problem, toContent } from "@/lib/program-draft";

const exercises = [
  { name: "Jalan kaki", amount: 10, unit: "menit" },
  { name: "Plank", amount: 20, unit: "detik" },
  { name: "Squat", amount: 10, unit: "kali" },
];

const content = (mealPattern: Content["mealPattern"]): Content => ({
  exercises,
  mealPattern,
  nutrition: [],
});

describe("program draft", () => {
  it("keeps an older unnamed portion as a row the doctor must name", () => {
    const draft = draftFrom(
      content({ portions: { MALAM: { amount: 1, unit: "piring kecil" } } }),
    );
    expect(draft.meals.MALAM.foods).toEqual([
      { name: "", amount: "1", unit: "piring kecil" },
    ]);
    expect(problem(draft)).toBe(
      "Lengkapi nama setiap makanan, atau hapus barisnya.",
    );
  });

  it("round-trips foods and water, and parses a comma decimal", () => {
    const draft = draftFrom(
      content({
        portions: {
          PAGI: {
            foods: [{ name: "Nasi merah", amount: 1.5, unit: "centong" }],
            waterLitres: 0.5,
          },
          SIANG: { waterLitres: 1 },
        },
      }),
    );
    expect(draft.meals.PAGI.foods[0]!.amount).toBe("1,5");
    expect(draft.meals.PAGI.water).toBe("0,5");

    expect(problem(draft)).toBeNull();
    const parsed = ProgramContent.safeParse(toContent(draft));
    expect(parsed.success).toBe(true);
    expect(parsed.data?.mealPattern.portions).toEqual({
      PAGI: {
        foods: [{ name: "Nasi merah", amount: 1.5, unit: "centong" }],
        waterLitres: 0.5,
      },
      SIANG: { waterLitres: 1 },
    });
  });

  it("drops a meal time the doctor left blank", () => {
    const draft = draftFrom(content({ portions: {} }));
    expect(problem(draft)).toBeNull();
    expect(toContent(draft).mealPattern.portions).toEqual({});
  });
});
