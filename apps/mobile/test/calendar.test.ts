import type { CoachingOptions, CommunityEventView, ScheduleView } from "@repo/contracts";
import { describe, expect, it } from "vitest";

import { agendaByDay, agendaItems, coachDays, nextBusyDay, startOfWeek, weekDays } from "@/lib/calendar";
import { hubClock, toIsoDate } from "@/lib/format";

const schedule = (over: Partial<ScheduleView>): ScheduleView => ({
  scheduleId: "s-1",
  profileId: "p-1",
  fullName: "Sari",
  memberNumber: null,
  type: "BASELINE",
  startsAt: "2026-11-12T02:00:00.000Z",
  durationMinutes: 60,
  location: "Hub Jakarta",
  officer: { userId: "u-1", name: "Coach Rina" },
  notes: null,
  motivationNote: null,
  status: "TERJADWAL",
  createdAt: "2026-11-01T00:00:00.000Z",
  hubTimezone: "Asia/Jakarta",
  ...over,
});

const event = (over: Partial<CommunityEventView>) =>
  ({
    eventId: "e-1",
    startsAt: "2026-11-12T00:00:00.000Z",
    durationMinutes: 120,
    location: "Taman Hub",
    educationTopic: "Tidur",
    status: "TERJADWAL",
    ...over,
  }) as CommunityEventView;

describe("member calendar", () => {
  it("starts weeks on Monday", () => {
    const sunday = new Date(2026, 10, 15);
    expect(toIsoDate(startOfWeek(sunday))).toBe("2026-11-09");
    expect(weekDays(startOfWeek(sunday)).map(toIsoDate).at(-1)).toBe("2026-11-15");
  });

  it("merges schedules and community sessions by day, in time order, without cancelled ones", () => {
    const items = agendaItems(
      [schedule({}), schedule({ scheduleId: "s-2", type: "SESI_COACHING", status: "DIBATALKAN" })],
      [event({})],
    );
    expect(items.map((i) => [i.kind, i.title])).toEqual([
      ["COMMUNITY", "Sesi komunitas: Tidur"],
      ["VISIT", "Baseline / Longevity Assessment"],
    ]);
    expect(hubClock("Asia/Jakarta").time(items[1]!.endsAt)).toBe("10.00");
    expect([...agendaByDay(items, hubClock("Asia/Jakarta")).keys()]).toEqual(["2026-11-12"]);
  });

  it("marks coach days, and whether that program week already has a session", () => {
    const options = {
      weeks: [
        { week: 1, startDate: "2026-11-09", endDate: "2026-11-15", session: schedule({ type: "SESI_COACHING" }) },
        { week: 2, startDate: "2026-11-16", endDate: "2026-11-22", session: null },
      ],
      days: [
        { date: "2026-11-13", week: 1, times: ["09:00"] },
        { date: "2026-11-17", week: 2, times: ["10:00", "10:15"] },
        { date: "2026-11-18", week: 2, times: [] },
      ],
    } as unknown as CoachingOptions;
    const coach = coachDays(options);
    expect(coach.get("2026-11-13")).toEqual({ times: ["09:00"], week: 1, booked: true });
    expect(coach.get("2026-11-17")?.booked).toBe(false);
    expect(coach.has("2026-11-18")).toBe(false);

    const agenda = agendaByDay(agendaItems([schedule({})], []), hubClock("Asia/Jakarta"));
    expect(nextBusyDay("2026-11-10", agenda, coach)).toBe("2026-11-12");
    expect(nextBusyDay("2026-11-12", agenda, coach)).toBe("2026-11-17");
  });

  it("dates and times follow the hub's zone, not the phone's", () => {
    const lateNightWib = new Date("2026-11-12T16:30:00Z");
    const wib = hubClock("Asia/Jakarta");
    const wita = hubClock("Asia/Makassar");
    const wit = hubClock("Asia/Jayapura");
    expect([wib.dayKey(lateNightWib), wib.time(lateNightWib), wib.label]).toEqual(["2026-11-12", "23.30", "WIB"]);
    expect([wita.dayKey(lateNightWib), wita.time(lateNightWib), wita.label]).toEqual(["2026-11-13", "00.30", "WITA"]);
    expect([wit.dayKey(lateNightWib), wit.time(lateNightWib), wit.label]).toEqual(["2026-11-13", "01.30", "WIT"]);
    expect(wita.schedule(lateNightWib)).toBe("Jumat, 13 Nov · 00.30 WITA");
  });
});
