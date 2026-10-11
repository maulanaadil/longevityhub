import { describe, expect, it } from "vitest";
import { addBusinessDays, parseHolidays, yymm } from "../src/time";

describe("addBusinessDays (review SLA, P1-T05)", () => {
  it("Fri 16:00 WITA + 2 business days → Tue 17:00 WITA", () => {
    const friday = new Date("2026-10-16T08:00:00Z"); // 16:00 WITA (UTC+8)
    const due = addBusinessDays(friday, 2, "Asia/Makassar");
    expect(due.toISOString()).toBe("2026-10-20T09:00:00.000Z"); // Tue 17:00 WITA
  });

  it("uses the hub timezone (WIB vs WIT)", () => {
    const at = new Date("2026-10-12T03:00:00Z"); // Monday
    expect(addBusinessDays(at, 1, "Asia/Jakarta").toISOString()).toBe(
      "2026-10-13T10:00:00.000Z",
    );
    expect(addBusinessDays(at, 1, "Asia/Jayapura").toISOString()).toBe(
      "2026-10-13T08:00:00.000Z",
    );
  });

  it("skips configured holidays", () => {
    const at = new Date("2026-10-12T03:00:00Z"); // Monday
    const cal = {
      holidays: parseHolidays("2026-10-13, 2026-10-14,bogus"),
      closingHour: 17,
    };
    expect(addBusinessDays(at, 1, "Asia/Jakarta", cal).toISOString()).toBe(
      "2026-10-15T10:00:00.000Z",
    );
  });

  it("formats the member-number period in hub time", () => {
    // 31 Oct 2026 20:00 UTC is already 1 Nov in WIT
    expect(yymm(new Date("2026-10-31T20:00:00Z"), "Asia/Jayapura")).toBe(
      "2611",
    );
    expect(yymm(new Date("2026-10-31T20:00:00Z"), "Asia/Jakarta")).toBe("2611");
    expect(yymm(new Date("2026-10-31T16:00:00Z"), "Asia/Jakarta")).toBe("2610");
  });
});
