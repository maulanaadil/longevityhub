import { describe, expect, it } from "vitest";
import { requireInternal } from "../src/internal";

describe("requireInternal", () => {
  it("refuses google mode without an audience", () => {
    expect(() =>
      requireInternal({ mode: "google", allowedCallers: ["a@x"] }),
    ).toThrow("INTERNAL_AUDIENCE");
  });

  it("accepts google mode with an audience, and dev mode without one", () => {
    expect(() =>
      requireInternal({
        mode: "google",
        audience: "https://notification.run.app",
        allowedCallers: ["a@x"],
      }),
    ).not.toThrow();
    expect(() =>
      requireInternal({ mode: "dev", allowedCallers: [] }),
    ).not.toThrow();
  });
});
