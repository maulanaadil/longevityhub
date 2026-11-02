import { TZDate } from "@date-fns/tz";
import { addDays, format, isWeekend } from "date-fns";

export interface BusinessCalendar {
  /** Holidays as `YYYY-MM-DD` (hub local dates). */
  holidays: ReadonlySet<string>;
  /** End of the business day in hub local time, e.g. 17. */
  closingHour: number;
  /** Start of the business day in hub local time; defaults to 8. */
  openingHour?: number;
}

export const DEFAULT_CALENDAR: BusinessCalendar = {
  holidays: new Set(),
  closingHour: 17,
};

export const parseHolidays = (csv: string | undefined): Set<string> =>
  new Set(
    (csv ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s)),
  );

const isBusinessDay = (d: Date, cal: BusinessCalendar) =>
  !isWeekend(d) && !cal.holidays.has(format(d, "yyyy-MM-dd"));

/**
 * Due time = closing hour (hub local time) of the N-th business day after `from`.
 * Example: submitted Fri 16:00 WIB, N=2 → Tue 17:00 WIB.
 */
export const addBusinessDays = (
  from: Date,
  businessDays: number,
  timezone: string,
  cal: BusinessCalendar = DEFAULT_CALENDAR,
): Date => {
  let local = new TZDate(from.getTime(), timezone);
  let counted = 0;
  while (counted < businessDays) {
    local = addDays(local, 1);
    if (isBusinessDay(local, cal)) counted++;
  }
  const due = new TZDate(
    local.getFullYear(),
    local.getMonth(),
    local.getDate(),
    cal.closingHour,
    0,
    0,
    timezone,
  );
  return new Date(due.getTime());
};

/** Weekday that is not a holiday, for a hub local date `YYYY-MM-DD`. */
export const isBusinessDate = (day: string, cal: BusinessCalendar) => {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !cal.holidays.has(day);
};

export const nextLocalDate = (day: string) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000)
    .toISOString()
    .slice(0, 10);

/** The instant of hub wall-clock `day` + `HH:MM` in `timezone`. */
export const atLocalTime = (day: string, time: string, timezone: string) => {
  const [y, m, d] = day.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(new TZDate(y!, m! - 1, d!, hh!, mm!, 0, timezone).getTime());
};

/** Formats a date as `YYMM` in the given timezone (member number period). */
export const yymm = (at: Date, timezone: string) =>
  format(new TZDate(at.getTime(), timezone), "yyMM");

export const localDate = (at: Date, timezone: string) =>
  format(new TZDate(at.getTime(), timezone), "yyyy-MM-dd");
