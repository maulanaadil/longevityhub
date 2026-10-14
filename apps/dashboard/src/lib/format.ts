const date = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const dateTime = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});
const dueDate = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const localDate = (value: string) => {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y!, m! - 1, d!, 12);
};

export const formatDate = (iso: string | null | undefined) =>
  iso ? date.format(new Date(iso)) : "–";
export const formatDateTime = (iso: string | null | undefined) =>
  iso ? dateTime.format(new Date(iso)) : "–";
export const formatDueDate = (iso: string | null | undefined) =>
  iso ? `${dueDate.format(new Date(iso))} WIB` : "–";
export const formatBirthDate = (value: string) => date.format(localDate(value));

export const ageFrom = (birthDate: string, today = new Date()) => {
  const birth = localDate(birthDate);
  let age = today.getFullYear() - birth.getFullYear();
  if (
    today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())
  )
    age -= 1;
  return age;
};

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
export const formatRupiah = (amount: number) => rupiah.format(amount);

const scheduleTime = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});
export const formatScheduleTime = (iso: string) =>
  `${scheduleTime.format(new Date(iso))} WIB`;

const ZONES: Record<string, { offset: string; label: string }> = {
  "Asia/Jakarta": { offset: "+07:00", label: "WIB" },
  "Asia/Makassar": { offset: "+08:00", label: "WITA" },
  "Asia/Jayapura": { offset: "+09:00", label: "WIT" },
};
const zone = (timezone: string) => ZONES[timezone] ?? ZONES["Asia/Jakarta"]!;

export const zoneLabel = (timezone: string) => zone(timezone).label;

/** Indonesian zones have no daylight saving, so a fixed offset is exact. */
export const zoneOffsetMinutes = (timezone: string) => {
  const [h, m] = zone(timezone).offset.slice(1).split(":").map(Number);
  return h! * 60 + m!;
};

/** `<input type=date|time>` values are wall-clock time at the hub; turn them into an ISO instant. */
export const hubDateTimeToIso = (
  date: string,
  time: string,
  timezone: string,
) => new Date(`${date}T${time}:00${zone(timezone).offset}`).toISOString();
