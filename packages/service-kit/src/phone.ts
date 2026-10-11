import { parsePhoneNumberFromString } from "libphonenumber-js";

/** Normalises Indonesian/international phone input to E.164 (`+62…`), or null when invalid. */
export const normalizePhone = (
  input: string,
  defaultCountry: "ID" = "ID",
): string | null => {
  const parsed = parsePhoneNumberFromString(input.trim(), defaultCountry);
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
};
