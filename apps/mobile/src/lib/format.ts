import { HUB_TIMEZONE_LABEL, HUB_TIMEZONE_OFFSET_MINUTES, type HubTimezone } from "@repo/contracts";

const dateTime = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const date = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" });
const shortDate = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" });
const dueDate = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long" });
const scheduleDay = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "short" });
const time = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" });
const dayMonth = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });

export const formatDateTime = (iso: string | null | undefined) => (iso ? dateTime.format(new Date(iso)) : "–");
export const formatDate = (iso: string | null | undefined) => (iso ? date.format(new Date(iso)) : "–");
export const formatDateShort = (iso: string | null | undefined) => (iso ? shortDate.format(new Date(iso)) : "–");
export const formatDueDate = (iso: string | null | undefined) => (iso ? dueDate.format(new Date(iso)) : "–");
export const formatDayMonth = (value: string | Date) => dayMonth.format(new Date(value));
export const formatTime = (value: string | Date) => time.format(new Date(value));

const RELATIVE_DAY: Record<number, string> = { [-1]: "Kemarin", 0: "Hari ini", 1: "Besok" };

export const formatRelativeDay = (value: string | Date, today = new Date()) => {
  const day = new Date(value);
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const offset = Math.round((midnight(day) - midnight(today)) / 86_400_000);
  return RELATIVE_DAY[offset] ?? formatDayMonth(day);
};

export const formatScheduleShort = (value: string | Date) => `${scheduleDay.format(new Date(value))} · ${formatTime(value)}`;
export const formatScheduleLong = (value: string | Date) => `${dueDate.format(new Date(value))} · ${formatTime(value)}`;

/** `YYYY-MM-DD` is a calendar date; parse it as local noon so no timezone shifts the day. */
export const parseLocalDate = (value: string) => {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y!, m! - 1, d!, 12);
};

export const formatLocalDate = (value: string | null | undefined) => (value ? date.format(parseLocalDate(value)) : "–");
export const formatLocalDateShort = (value: string | null | undefined) =>
  value ? shortDate.format(parseLocalDate(value)) : "–";

export const ageFrom = (birthDate: string, today = new Date()) => {
  const birth = parseLocalDate(birthDate);
  let age = today.getFullYear() - birth.getFullYear();
  const beforeBirthday =
    today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate());
  if (beforeBirthday) age -= 1;
  return age;
};

export const firstName = (fullName: string | null | undefined) => fullName?.trim().split(/\s+/)[0] ?? "";

export const toIsoDate = (value: Date) =>
  `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
export const formatRupiah = (amount: number) => rupiah.format(amount);

const utc = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("id-ID", { ...options, timeZone: "UTC" });
const hubScheduleDay = utc({ weekday: "long", day: "numeric", month: "short" });
const hubDayLong = utc({ weekday: "long", day: "numeric", month: "long" });
const hubDayMonth = utc({ day: "numeric", month: "short" });
const twoDigits = (n: number) => String(n).padStart(2, "0");

/**
 * Visits and sessions happen at the hub, so their dates and times follow the hub's zone (WIB, WITA or WIT), not the
 * phone's. Shifting by the fixed offset and formatting in UTC avoids depending on the device's timezone database.
 */
export const hubClock = (timeZone: HubTimezone) => {
  const offsetMs = HUB_TIMEZONE_OFFSET_MINUTES[timeZone] * 60_000;
  const wall = (d: Date) => new Date(d.getTime() + offsetMs);
  const label = HUB_TIMEZONE_LABEL[timeZone];
  const time = (d: Date) => `${twoDigits(wall(d).getUTCHours())}.${twoDigits(wall(d).getUTCMinutes())}`;
  return {
    label,
    dayKey: (d: Date) => wall(d).toISOString().slice(0, 10),
    time,
    dayMonth: (d: Date) => hubDayMonth.format(wall(d)),
    schedule: (d: Date) => `${hubScheduleDay.format(wall(d))} · ${time(d)} ${label}`,
    dayLong: (d: Date) => hubDayLong.format(wall(d)),
  };
};

export type HubClock = ReturnType<typeof hubClock>;
