import {
  HUB_TIMEZONE_LABEL,
  HUB_TIMEZONE_OFFSET_MINUTES,
  type HubTimezone,
} from "@repo/contracts";

const date = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const localDate = (value: string) => {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y!, m! - 1, d!, 12);
};

export const formatDate = (iso: string | null | undefined) =>
  iso ? date.format(new Date(iso)) : "–";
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

export const zoneLabel = (timezone: HubTimezone) =>
  HUB_TIMEZONE_LABEL[timezone];

export const zoneOffsetMinutes = (timezone: HubTimezone) =>
  HUB_TIMEZONE_OFFSET_MINUTES[timezone];

/** Instants print as wall-clock time at the hub, shifted by its offset and formatted in UTC. */
const atHub = (iso: string, timezone: HubTimezone) =>
  new Date(Date.parse(iso) + zoneOffsetMinutes(timezone) * 60_000);

const hubDate = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
export const formatHubDate = (
  iso: string | null | undefined,
  timezone: HubTimezone,
) => (iso ? hubDate.format(atHub(iso, timezone)) : "–");

const inHub =
  (format: Intl.DateTimeFormat) =>
  (iso: string | null | undefined, timezone: HubTimezone) =>
    iso ? `${format.format(atHub(iso, timezone))} ${zoneLabel(timezone)}` : "–";

export const formatDateTime = inHub(
  new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }),
);
export const formatDayTime = inHub(
  new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }),
);

/** `<input type=date|time>` values are wall-clock time at the hub; turn them into an ISO instant. */
export const hubDateTimeToIso = (
  date: string,
  time: string,
  timezone: HubTimezone,
) =>
  new Date(
    Date.parse(`${date}T${time}:00Z`) - zoneOffsetMinutes(timezone) * 60_000,
  ).toISOString();
