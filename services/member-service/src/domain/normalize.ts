/** Honorifics and degrees stripped before name matching. */
const TITLES = new Set([
  "dr",
  "drg",
  "prof",
  "ir",
  "h",
  "hj",
  "kh",
  "st",
  "s",
  "se",
  "sh",
  "skom",
  "sked",
  "spd",
  "mm",
  "mba",
  "msc",
  "bapak",
  "bpk",
  "ibu",
  "sdr",
  "sdri",
  "tn",
  "ny",
  "nn",
  "mr",
  "mrs",
  "ms",
]);

/**
 * Lower-case, strip academic degrees (written after a comma, e.g. ", S.Kom"), honorifics,
 * punctuation and extra spaces (used for duplicate matching).
 */
export const normalizeName = (name: string): string =>
  (name.split(",")[0] ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.,'`’\-]/g, " ")
    .split(/\s+/)
    .filter((part) => part && !TITLES.has(part))
    .join(" ");

/** Identity numbers are compared without spaces/dots and in upper case. */
export const normalizeIdentityNumber = (value: string) =>
  value.replace(/[\s.\-]/g, "").toUpperCase();

export const maskIdentity = (last4: string | null) =>
  last4 ? `••••••••${last4}` : null;
