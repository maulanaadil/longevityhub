import { describe, expect, it } from "vitest";
import { PackageInput } from "@repo/contracts";
import { DRAFT_PACKAGES } from "../src/db/seed-data";
import { formatMemberNumber } from "../src/domain/member-number";

describe("member number", () => {
  it("formats LH-{KODEHUB}-{YYMM}-{SEQ5}", () => {
    expect(formatMemberNumber("JKT01", "2610", 42)).toBe("LH-JKT01-2610-00042");
  });
});

describe("seed data", () => {
  it("DRAF packages pass the same validation as the dashboard", () => {
    for (const p of DRAFT_PACKAGES) {
      expect(PackageInput.safeParse(p).success, p.code).toBe(true);
    }
    expect(new Set(DRAFT_PACKAGES.map((p) => p.code)).size).toBe(
      DRAFT_PACKAGES.length,
    );
  });
});
