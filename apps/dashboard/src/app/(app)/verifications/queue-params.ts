export const PERIOD_OPTIONS = [
  { value: "1", label: "Hari ini" },
  { value: "7", label: "7 hari terakhir" },
  { value: "30", label: "30 hari terakhir" },
  { value: "90", label: "90 hari terakhir" },
] as const;

export const periodDays = (value: string | undefined) =>
  PERIOD_OPTIONS.some((p) => p.value === value) ? Number(value) : null;
