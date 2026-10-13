import { TZDate } from "@date-fns/tz";
import { addDays, format, isWeekend } from "date-fns";

export interface BusinessCalendar {
  /** Holidays as `YYYY-MM-DD` (hub local dates). */
  holidays: ReadonlySet<string>;
  /** End of the business day in hub local time, e.g. 17. */
  closingHour: number;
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

/** Formats a date as `YYMM` in the given timezone (member number period). */
export const yymm = (at: Date, timezone: string) =>
  format(new TZDate(at.getTime(), timezone), "yyMM");

export const localDate = (at: Date, timezone: string) =>
  format(new TZDate(at.getTime(), timezone), "yyyy-MM-dd");
