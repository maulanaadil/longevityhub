import type { CoachingOptions, CommunityEventView, ScheduleStatus, ScheduleType, ScheduleView } from "@repo/contracts";

import type { HubClock } from "@/lib/format";
import { SCHEDULE_TYPE_LABEL } from "@/lib/labels";

export type AgendaKind = "VISIT" | "COACHING" | "COMMUNITY";

export type AgendaItem = {
  id: string;
  kind: AgendaKind;
  startsAt: Date;
  endsAt: Date;
  title: string;
  detail: string;
  status: ScheduleStatus;
};

export type CoachDay = { times: string[]; week: number; booked: boolean };

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export const addDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

/** Weeks start on Monday, as Indonesian calendars do. */
export const startOfWeek = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));

export const weekDays = (start: Date) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

const kindOf = (type: ScheduleType): AgendaKind => (type === "SESI_COACHING" ? "COACHING" : "VISIT");

const end = (startsAt: Date, minutes: number) => new Date(startsAt.getTime() + minutes * 60_000);

export const agendaItems = (schedules: ScheduleView[], events: CommunityEventView[]): AgendaItem[] =>
  [
    ...schedules.map((s): AgendaItem => {
      const startsAt = new Date(s.startsAt);
      return {
        id: s.scheduleId,
        kind: kindOf(s.type),
        startsAt,
        endsAt: end(startsAt, s.durationMinutes),
        title: SCHEDULE_TYPE_LABEL[s.type],
        detail: `${s.location} · ${s.officer.name}`,
        status: s.status,
      };
    }),
    ...events.map((e): AgendaItem => {
      const startsAt = new Date(e.startsAt);
      return {
        id: e.eventId,
        kind: "COMMUNITY",
        startsAt,
        endsAt: end(startsAt, e.durationMinutes),
        title: `Sesi komunitas: ${e.educationTopic}`,
        detail: e.location,
        status: e.status,
      };
    }),
  ]
    .filter((item) => item.status !== "DIBATALKAN")
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

export const agendaByDay = (items: AgendaItem[], clock: HubClock) => {
  const days = new Map<string, AgendaItem[]>();
  for (const item of items) {
    const key = clock.dayKey(item.startsAt);
    days.set(key, [...(days.get(key) ?? []), item]);
  }
  return days;
};

/** Days on which the member's Health Coach still has free coaching slots, keyed by hub date. */
export const coachDays = (options: CoachingOptions | undefined) => {
  const days = new Map<string, CoachDay>();
  for (const day of options?.days ?? []) {
    if (!day.times.length) continue;
    const session = options?.weeks[day.week - 1]?.session;
    days.set(day.date, { times: day.times, week: day.week, booked: !!session && session.status !== "DIBATALKAN" });
  }
  return days;
};

/** The first day after `after` (a `YYYY-MM-DD` key) that has an agenda item or a free coaching slot. */
export const nextBusyDay = (after: string, agenda: Map<string, AgendaItem[]>, coach: Map<string, CoachDay>) => {
  const keys = [...agenda.keys(), ...[...coach.entries()].filter(([, d]) => !d.booked).map(([k]) => k)];
  return keys.filter((k) => k > after).sort()[0];
};
