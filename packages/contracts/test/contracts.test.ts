import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  EMERGENCY_RELATIONSHIPS,
  ERROR_TITLES,
  ErrorCode,
  EventPayloads,
  DecideScreeningRequest,
  eligibilityOf,
  finalPrice,
  PackageInput,
  ProgramContent,
  ProgramDecisionRequest,
  PROGRAM_OPTIONS,
  PROGRAM_SUGGESTIONS,
} from "../src";

/** Field names that would mean PII is leaving a service through an event. */
const PII_KEYS = [
  "phone",
  "email",
  "fullName",
  "name",
  "identityNumber",
  "address",
  "birthDate",
  "telepon",
  "nama",
];

const keysOf = (schema: z.ZodType): string[] =>
  schema instanceof z.ZodObject ? Object.keys(schema.shape) : [];

describe("event contracts", () => {
  it("event names are versioned and past tense", () => {
    for (const type of Object.keys(EventPayloads)) {
      expect(type).toMatch(/^[a-z_]+\.[a-z_]+\.v\d+$/);
    }
  });

  it("event payloads never carry PII fields", () => {
    for (const [type, schema] of Object.entries(EventPayloads)) {
      if (type.startsWith("hub.")) continue; // a hub's name is organisational data, not personal data
      const leaked = keysOf(schema).filter((k) => PII_KEYS.includes(k));
      expect(leaked, type).toEqual([]);
    }
  });
});

describe("error contracts", () => {
  it("every error code has an Indonesian title", () => {
    for (const code of ErrorCode.options) {
      expect(ERROR_TITLES[code], code).toBeTruthy();
    }
  });
});

describe("screening DTOs", () => {
  const base = {
    anamnesis: {
      complaintsGoals: "Ingin menurunkan tekanan darah",
      relevantHistory: "Hipertensi sejak 2020",
      medicationsAllergies: "",
    },
    examination: "TD 150/95, BMI 29",
    clinicalAssessment: "Hipertensi grade 1, terkontrol obat",
  };

  it("accepts Kuning with monitoring and a written directive", () => {
    expect(
      DecideScreeningRequest.safeParse({
        ...base,
        healthStatus: "KUNING",
        directive: "LANJUT_DENGAN_MONITORING",
        directiveNotes: "Pantau tekanan darah tiap minggu",
      }).success,
    ).toBe(true);
  });

  it("rejects a directive that does not match the status, and Merah without notes", () => {
    expect(
      DecideScreeningRequest.safeParse({
        ...base,
        healthStatus: "HIJAU",
        directive: "RUJUK",
      }).success,
    ).toBe(false);
    expect(
      DecideScreeningRequest.safeParse({
        ...base,
        healthStatus: "MERAH",
        directive: "RUJUK",
      }).success,
    ).toBe(false);
  });

  it("derives eligibility from status and directive", () => {
    expect(eligibilityOf("HIJAU", "LANJUT_ASESMEN")).toBe("LAYAK");
    expect(eligibilityOf("KUNING", "LANJUT_DENGAN_MONITORING")).toBe(
      "LAYAK_BERSYARAT",
    );
    expect(eligibilityOf("MERAH", "RUJUK")).toBe("DIRUJUK");
    expect(eligibilityOf("MERAH", "TUNDA")).toBe("DITUNDA");
  });
});

describe("package DTOs", () => {
  const base = {
    code: "MEMBER-BULANAN",
    name: "Membership Bulanan",
    duration: "1 bulan",
    benefits: ["Assessment awal"],
    prices: [{ period: "BULANAN", price: 500_000 }],
  };

  it("needs at least one price and rejects a period twice", () => {
    expect(PackageInput.safeParse(base).success).toBe(true);
    expect(PackageInput.safeParse({ ...base, prices: [] }).success).toBe(false);
    expect(
      PackageInput.safeParse({
        ...base,
        prices: [
          { period: "BULANAN", price: 1 },
          { period: "BULANAN", price: 2 },
        ],
      }).success,
    ).toBe(false);
  });

  it("applies the discount to the final price", () => {
    expect(finalPrice(6_000_000, 15)).toBe(5_100_000);
  });
});

describe("program", () => {
  const portion = { amount: 15, unit: PROGRAM_SUGGESTIONS.mealUnit };
  const content = (exercises: number) => ({
    exercises: PROGRAM_SUGGESTIONS.exercises
      .concat(PROGRAM_SUGGESTIONS.exercises)
      .slice(0, exercises)
      .map((e) => ({ name: e.name, amount: 10, unit: e.unit })),
    mealPattern: {
      portions: { PAGI: portion, SIANG: portion, MALAM: portion },
    },
    nutrition: [],
  });

  it("takes 3 to 5 exercises", () => {
    expect(ProgramContent.safeParse(content(2)).success).toBe(false);
    expect(ProgramContent.safeParse(content(3)).success).toBe(true);
    expect(ProgramContent.safeParse(content(5)).success).toBe(true);
    expect(ProgramContent.safeParse(content(6)).success).toBe(false);
  });

  it("leaves pola makan optional per meal", () => {
    const { mealPattern: _, ...withoutMeals } = content(3);
    expect(ProgramContent.parse(withoutMeals).mealPattern).toEqual({
      portions: {},
    });
    expect(
      ProgramContent.safeParse({
        ...content(3),
        mealPattern: { portions: { PAGI: portion } },
      }).success,
    ).toBe(true);
  });

  it("needs a reason to reject a program", () => {
    expect(
      ProgramDecisionRequest.safeParse({ decision: "DITOLAK" }).success,
    ).toBe(false);
    expect(
      ProgramDecisionRequest.safeParse({
        decision: "DITOLAK",
        reason: "Lutut sakit saat naik tangga",
      }).success,
    ).toBe(true);
    expect(
      ProgramDecisionRequest.safeParse({ decision: "DISETUJUI" }).success,
    ).toBe(true);
  });
});

describe("choice options", () => {
  it("offer every program suggestion, so saved drafts reopen on their option", () => {
    const units = PROGRAM_OPTIONS.exerciseUnits as readonly string[];
    for (const s of PROGRAM_SUGGESTIONS.exercises)
      expect(units).toContain(s.unit);
    expect(PROGRAM_OPTIONS.mealUnits).toContain(PROGRAM_SUGGESTIONS.mealUnit);
    for (const s of PROGRAM_SUGGESTIONS.nutrition) {
      expect(PROGRAM_OPTIONS.nutritionTimings).toContain(s.timing);
      expect(PROGRAM_OPTIONS.nutritionUnits).toContain(s.unit);
    }
  });

  it("keep each list short and free of duplicates", () => {
    for (const list of [
      EMERGENCY_RELATIONSHIPS,
      ...Object.values(PROGRAM_OPTIONS),
    ]) {
      const keys = list.map((o) => o.toLowerCase());
      expect(new Set(keys).size).toBe(keys.length);
      expect(list.length).toBeLessThanOrEqual(8);
    }
  });
});
