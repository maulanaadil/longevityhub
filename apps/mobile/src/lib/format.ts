const dateTime = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const date = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" });
const dueDate = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long" });

export const formatDateTime = (iso: string | null | undefined) => (iso ? dateTime.format(new Date(iso)) : "–");
export const formatDate = (iso: string | null | undefined) => (iso ? date.format(new Date(iso)) : "–");
export const formatDueDate = (iso: string | null | undefined) => (iso ? dueDate.format(new Date(iso)) : "–");

/** `YYYY-MM-DD` is a calendar date; parse it as local noon so no timezone shifts the day. */
export const parseLocalDate = (value: string) => {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y!, m! - 1, d!, 12);
};

export const formatBirthDate = (value: string | null | undefined) => (value ? date.format(parseLocalDate(value)) : "–");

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
