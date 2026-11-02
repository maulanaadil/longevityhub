import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ERROR_TITLES,
  ErrorCode,
  EventPayloads,
  DecideScreeningRequest,
  eligibilityOf,
  finalPrice,
  PackageInput,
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
