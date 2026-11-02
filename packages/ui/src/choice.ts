export const OTHER_LABEL = "Lainnya";

export type Choice = { option: string | null; other: boolean };

const key = (value: string) => value.trim().toLowerCase();

/** Saved values stay free text, so anything outside the list reopens as Lainnya. */
export const choiceOf = (value: string, options: readonly string[]): Choice => {
  if (!value.trim()) return { option: null, other: false };
  const option = options.find((o) => key(o) === key(value)) ?? null;
  return { option, other: option === null };
};
