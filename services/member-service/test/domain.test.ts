import { describe, expect, it } from "vitest";
import { formatMemberNumber } from "../src/domain/member-number";

describe("member number", () => {
  it("formats LH-{KODEHUB}-{YYMM}-{SEQ5}", () => {
    expect(formatMemberNumber("JKT01", "2610", 42)).toBe("LH-JKT01-2610-00042");
  });
});
