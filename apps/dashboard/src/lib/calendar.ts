import type { HubTimezone } from "@repo/contracts";
import { zoneOffsetMinutes } from "./format";

export type CalendarView = "day" | "week" | "month";

export const CALENDAR_VIEWS: { value: CalendarView; label: string }[] = [
  { value: "day", label: "Hari" },
  { value: "week", label: "Minggu" },
  { value: "month", label: "Bulan" },
];

/** A calendar day is a hub wall-clock date `YYYY-MM-DD`; it is held as UTC midnight so no server timezone leaks in. */
const DAY_MS = 86_400_000;
const fromDay = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

export const isDay = (value: string | undefined): value is string =>
  !!value &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !isNaN(fromDay(value).getTime());

export const addDays = (day: string, days: number) =>
  toDay(new Date(fromDay(day).getTime() + days * DAY_MS));

export const wallClock = (iso: string, timezone: HubTimezone) => {
  const wall = new Date(Date.parse(iso) + zoneOffsetMinutes(timezone) * 60_000);
  return {
    day: toDay(wall),
    minutes: wall.getUTCHours() * 60 + wall.getUTCMinutes(),
  };
};

export const todayIn = (timezone: HubTimezone) =>
  wallClock(new Date().toISOString(), timezone).day;

export const startOfWeek = (day: string) =>
  addDays(day, -((fromDay(day).getUTCDay() + 6) % 7));

const startOfMonth = (day: string) => `${day.slice(0, 7)}-01`;

const addMonths = (day: string, months: number) => {
  const d = fromDay(startOfMonth(day));
  d.setUTCMonth(d.getUTCMonth() + months);
  return toDay(d);
};

/** Days shown by a view; the month view fills whole weeks, Monday first. */
export const visibleDays = (view: CalendarView, day: string) => {
  if (view === "day") return [day];
  if (view === "week")
    return Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(day), i));
  const first = startOfWeek(startOfMonth(day));
  const last = startOfWeek(addDays(addMonths(day, 1), -1));
  const count =
    (fromDay(last).getTime() - fromDay(first).getTime()) / DAY_MS + 7;
  return Array.from({ length: count }, (_, i) => addDays(first, i));
};

export const shift = (view: CalendarView, day: string, direction: 1 | -1) =>
  view === "month"
    ? addMonths(day, direction)
    : addDays(day, direction * (view === "week" ? 7 : 1));

export const wallToIso = (day: string, timezone: HubTimezone) =>
  new Date(
    fromDay(day).getTime() - zoneOffsetMinutes(timezone) * 60_000,
  ).toISOString();

const fmt = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("id-ID", { ...options, timeZone: "UTC" });
const monthYear = fmt({ month: "long", year: "numeric" });
const dayMonthYear = fmt({ day: "numeric", month: "long", year: "numeric" });
const dayMonth = fmt({ day: "numeric", month: "long" });
const longDay = fmt({
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const weekdayShort = fmt({ weekday: "short" });
const monthShort = fmt({ month: "short" });

export const formatMonthYear = (day: string) => monthYear.format(fromDay(day));
export const formatLongDay = (day: string) => longDay.format(fromDay(day));
export const formatWeekday = (day: string) => weekdayShort.format(fromDay(day));
export const formatMonthShort = (day: string) =>
  monthShort.format(fromDay(day));
export const dayOfMonth = (day: string) => fromDay(day).getUTCDate();

export const formatRange = (view: CalendarView, day: string) => {
  if (view === "day") return formatLongDay(day);
  if (view === "month") return formatMonthYear(day);
  const days = visibleDays("week", day);
  const first = days[0]!;
  const last = days[6]!;
  return first.slice(0, 7) === last.slice(0, 7)
    ? `${dayOfMonth(first)} – ${dayMonthYear.format(fromDay(last))}`
    : `${dayMonth.format(fromDay(first))} – ${dayMonthYear.format(fromDay(last))}`;
};

const clock = (minutes: number, separator: string) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}${separator}${String(minutes % 60).padStart(2, "0")}`;

export const formatClock = (minutes: number) => clock(minutes, ".");
export const toTimeInput = (minutes: number) => clock(minutes, ":");
export const fromTimeInput = (value: string | undefined) => {
  const match = value?.match(/^(\d{2}):(\d{2})$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};
