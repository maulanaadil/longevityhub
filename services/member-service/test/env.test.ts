import { describe, expect, it } from "vitest";
import { loadMemberEnv } from "../src/env";

const base = {
  DATABASE_URL: "postgres://localhost/member_db",
  INTERNAL_AUTH_MODE: "google",
};

describe("member-service env", () => {
  it("delivers events to the local notification-service by default", () => {
    expect(loadMemberEnv(base)).toMatchObject({
      EVENT_TRANSPORT: "http",
      EVENT_HTTP_SUBSCRIBERS: "http://localhost:8083/internal/events",
    });
  });

  it("refuses the local transports in production", () => {
    for (const EVENT_TRANSPORT of [undefined, "http", "log"])
      expect(() =>
        loadMemberEnv({ ...base, NODE_ENV: "production", EVENT_TRANSPORT }),
      ).toThrow("EVENT_TRANSPORT must be pubsub");
    expect(
      loadMemberEnv({
        ...base,
        NODE_ENV: "production",
        EVENT_TRANSPORT: "pubsub",
      }).EVENT_TRANSPORT,
    ).toBe("pubsub");
  });

  it("keeps Midtrans off without a key and refuses a sandbox key in production mode", () => {
    expect(loadMemberEnv({ ...base, MIDTRANS_SERVER_KEY: "" })).toMatchObject({
      MIDTRANS_SERVER_KEY: undefined,
      MIDTRANS_IS_PRODUCTION: false,
    });
    expect(() =>
      loadMemberEnv({
        ...base,
        MIDTRANS_SERVER_KEY: "SB-Mid-server-x",
        MIDTRANS_IS_PRODUCTION: "true",
      }),
    ).toThrow("sandbox key cannot run with MIDTRANS_IS_PRODUCTION");
    expect(
      loadMemberEnv({
        ...base,
        NODE_ENV: "production",
        EVENT_TRANSPORT: "pubsub",
        MIDTRANS_SERVER_KEY: "SB-Mid-server-x",
      }).MIDTRANS_IS_PRODUCTION,
    ).toBe(false);
  });
});
