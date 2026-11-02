import { describe, expect, it } from "vitest";

import { choiceOf } from "../src/choice";

const RELATIONSHIPS = ["Suami", "Istri", "Orang tua", "Anak"] as const;

describe("choiceOf", () => {
  it("selects the option a saved value matches", () => {
    expect(choiceOf("Istri", RELATIONSHIPS)).toEqual({
      option: "Istri",
      other: false,
    });
  });

  it("matches ignoring case and surrounding spaces", () => {
    expect(choiceOf("  orang TUA ", RELATIONSHIPS)).toEqual({
      option: "Orang tua",
      other: false,
    });
  });

  it("selects nothing for an empty value", () => {
    expect(choiceOf("", RELATIONSHIPS)).toEqual({ option: null, other: false });
    expect(choiceOf("   ", RELATIONSHIPS)).toEqual({
      option: null,
      other: false,
    });
  });

  it("treats a value outside the options as Lainnya, keeping the text", () => {
    expect(choiceOf("Sepupu", RELATIONSHIPS)).toEqual({
      option: null,
      other: true,
    });
  });
});
