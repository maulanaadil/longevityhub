import { describe, expect, it } from "vitest";
import { formatMemberNumber } from "../src/domain/member-number";
import {
  maskIdentity,
  normalizeIdentityNumber,
  normalizeName,
} from "../src/domain/normalize";
import {
  editableSections,
  unmetRequirements,
  type RegistrationSnapshot,
} from "../src/domain/requirements";

const complete: RegistrationSnapshot = {
  hubId: "h",
  fullName: "Siti",
  birthDate: "1980-01-01",
  sex: "PEREMPUAN",
  phone: "+62812",
  address: "Jl",
  city: "Jakarta",
  province: "DKI",
  identityType: "KTP",
  hasIdentityNumber: true,
  identityDocumentUploaded: true,
  emergencyContactCount: 1,
  mandatoryConsentTextIds: ["privasi", "hak"],
  rightsTextId: "hak",
  agreedConsentTextIds: ["privasi", "hak"],
  phoneVerified: true,
  identityChecked: true,
  teachBackDone: true,
  openDuplicates: 0,
};

const rules = [
  { code: "PROFIL_WAJIB", side: "MEMBER", description: "" },
  { code: "KONTAK_DARURAT", side: "MEMBER", description: "" },
  { code: "PERSETUJUAN_WAJIB", side: "MEMBER", description: "" },
  { code: "KONTAK_TERVERIFIKASI", side: "ADMIN", description: "" },
  { code: "TIDAK_ADA_DUPLIKAT_TERBUKA", side: "ADMIN", description: "" },
] as const;

describe("registration requirements", () => {
  it("passes a complete registration", () => {
    expect(unmetRequirements([...rules], complete)).toEqual([]);
  });

  it("reports missing items per side", () => {
    const s = {
      ...complete,
      emergencyContactCount: 0,
      agreedConsentTextIds: ["hak"],
      phoneVerified: false,
      openDuplicates: 1,
    };
    expect(
      unmetRequirements([...rules], s, "MEMBER").map((r) => r.code),
    ).toEqual(["KONTAK_DARURAT", "PERSETUJUAN_WAJIB"]);
    expect(
      unmetRequirements([...rules], s, "ADMIN").map((r) => r.code),
    ).toEqual(["KONTAK_TERVERIFIKASI", "TIDAK_ADA_DUPLIKAT_TERBUKA"]);
  });

  it("only flagged sections are editable after a fix request", () => {
    expect(
      editableSections("PERLU_PERBAIKAN", { contact: "x", consents: "y" }),
    ).toEqual(["contact", "consents"]);
    expect(editableSections("MENUNGGU_REVIEW", null)).toEqual([]);
    expect(editableSections("TERVERIFIKASI", null)).toEqual([]);
  });
});

describe("normalisation", () => {
  it("strips titles and punctuation from names", () => {
    expect(normalizeName("Dr. H. Ahmad   Fauzi, S.Kom")).toBe("ahmad fauzi");
    expect(normalizeName("Hj. Siti Rahmawati")).toBe("siti rahmawati");
  });

  it("normalises identity numbers and masks them", () => {
    expect(normalizeIdentityNumber("3171 2345.6789-0001")).toBe(
      "3171234567890001",
    );
    expect(maskIdentity("0001")).toBe("••••••••0001");
  });

  it("formats member numbers", () => {
    expect(formatMemberNumber("JKT01", "2610", 42)).toBe("LH-JKT01-2610-00042");
  });
});
