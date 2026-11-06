import { describe, expect, it } from "vitest";
import { loadNotificationEnv } from "../src/env";

const production = {
  DATABASE_URL: "postgres://localhost/notification_db",
  INTERNAL_AUTH_MODE: "google",
  NODE_ENV: "production",
};

describe("notification-service env", () => {
  it("refuses production without Expo push and its access token", () => {
    for (const env of [
      production,
      { ...production, EXPO_ACCESS_TOKEN: "secret", PUSH_TRANSPORT: "log" },
    ])
      expect(() => loadNotificationEnv(env)).toThrow("EXPO_ACCESS_TOKEN");
    expect(
      loadNotificationEnv({ ...production, EXPO_ACCESS_TOKEN: "secret" })
        .PUSH_TRANSPORT,
    ).toBe("expo");
  });
});
