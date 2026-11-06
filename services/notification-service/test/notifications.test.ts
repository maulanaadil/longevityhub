import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  inject,
  vi,
} from "vitest";
import {
  NotificationType,
  type EventEnvelope,
  type EventPayload,
} from "@repo/contracts";
import { toPushBody } from "@repo/events";
import {
  createDb,
  createJwtVerifier,
  createLogger,
  uuidv7,
} from "@repo/service-kit";
import {
  createTestKeys,
  jsonRequest,
  TEST_AUDIENCE,
  TEST_ISSUER,
} from "@repo/service-kit/testing";
import { buildApp } from "../src/app";
import type { PushMessage } from "../src/modules/notifications/push";
import { notificationTypeEnum } from "../src/modules/notifications/schema";

type Requested = EventPayload<"notification.requested.v1">;

const { db, close } = createDb(inject("databaseUrl"), { max: 5 });
let keys: Awaited<ReturnType<typeof createTestKeys>>;
let app: ReturnType<typeof buildApp>;
const pushes: PushMessage[] = [];
let invalid: string[] = [];
let pushFails = false;
const logger = createLogger({ service: "notification-test", level: "silent" });
const warn = vi.spyOn(logger, "warn");
const moves = () =>
  warn.mock.calls.filter((c) => c[1] === "push token moved to another account");

beforeAll(async () => {
  keys = await createTestKeys();
  app = buildApp({
    db,
    logger,
    push: {
      send: async (messages) => {
        if (pushFails) throw new Error("expo down");
        pushes.push(...messages);
        return { invalidTokens: invalid };
      },
    },
    verifier: createJwtVerifier({
      issuer: TEST_ISSUER,
      audience: TEST_AUDIENCE,
      jwks: keys.jwks,
    }),
    internalAuth: { mode: "dev", allowedCallers: [] },
    docs: false,
  });
});

afterAll(close);

beforeEach(async () => {
  pushes.length = 0;
  invalid = [];
  pushFails = false;
  warn.mockClear();
  await db.execute(
    sql`truncate table notifikasi, perangkat_push, processed_events`,
  );
});

const user = async () => {
  const userId = randomUUID();
  const token = await keys.sign({ sub: userId, roles: ["MEMBER"], mfa: false });
  return { userId, token };
};

const call = async (
  method: string,
  path: string,
  body?: unknown,
  opts: Parameters<typeof jsonRequest>[2] = {},
) => {
  const res = await app.request(path, jsonRequest(method, body, opts));
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : undefined };
};

const event = (data: Partial<Requested> & { userIds: string[] }) => {
  const envelope: EventEnvelope<Requested> = {
    id: uuidv7(),
    type: "notification.requested.v1",
    source: "member-service",
    occurredAt: new Date().toISOString(),
    aggregateId: randomUUID(),
    aggregateVersion: 1,
    hubId: null,
    actor: { userId: null, role: "system" },
    data: {
      hubId: null,
      type: "ORDER_PROGRAM",
      title: "Order program baru",
      body: "Seorang member sudah menyetujui ketentuan.",
      target: { kind: "PROGRAM", id: randomUUID() },
      ...data,
    },
  };
  return envelope;
};

const internal = (caller: string): Record<string, string> =>
  caller ? { "x-internal-caller": caller } : {};

const deliver = (envelope: EventEnvelope, caller = "member-service") =>
  call("POST", "/internal/events", toPushBody(envelope), {
    headers: internal(caller),
  });

const device = (token: string, n = 1) =>
  call(
    "PUT",
    "/v1/me/devices",
    { token: `ExponentPushToken[device-${n}]`, platform: "android" },
    { token },
  );

const inbox = async (token: string) =>
  (await call("GET", "/v1/me/notifications", undefined, { token })).body;

describe("notification.requested.v1", () => {
  it("writes one inbox row per user and pushes to each of their devices", async () => {
    const doctor = await user();
    const other = await user();
    await device(doctor.token, 1);
    await device(doctor.token, 2);
    const e = event({ userIds: [doctor.userId, doctor.userId, other.userId] });

    const res = await deliver(e);

    expect(res.body).toEqual({ result: "processed" });
    const mine = await inbox(doctor.token);
    expect(mine.unreadCount).toBe(1);
    expect(mine.items[0]).toMatchObject({
      type: "ORDER_PROGRAM",
      title: "Order program baru",
      target: e.data.target,
      readAt: null,
    });
    expect((await inbox(other.token)).unreadCount).toBe(1);
    expect(pushes.map((p) => p.to).sort()).toEqual([
      "ExponentPushToken[device-1]",
      "ExponentPushToken[device-2]",
    ]);
    expect(pushes[0]).toMatchObject({
      title: "Order program baru",
      data: {
        notificationId: mine.items[0].notificationId,
        type: "ORDER_PROGRAM",
      },
    });
  });

  it("ignores a redelivered event: no second row, no second push", async () => {
    const doctor = await user();
    await device(doctor.token);
    const e = event({ userIds: [doctor.userId] });

    await deliver(e);
    const again = await deliver(e);

    expect(again.body).toEqual({ result: "duplicate" });
    expect((await inbox(doctor.token)).items).toHaveLength(1);
    expect(pushes).toHaveLength(1);
  });

  it("forgets a token Expo reports as no longer registered", async () => {
    const doctor = await user();
    await device(doctor.token);
    invalid = ["ExponentPushToken[device-1]"];

    await deliver(event({ userIds: [doctor.userId] }));
    invalid = [];
    pushes.length = 0;
    await deliver(event({ userIds: [doctor.userId] }));

    expect(pushes).toEqual([]);
  });

  it("keeps the inbox row and acknowledges the event when push fails", async () => {
    const doctor = await user();
    await device(doctor.token);
    pushFails = true;

    const res = await deliver(event({ userIds: [doctor.userId] }));

    expect(res).toEqual({ status: 200, body: { result: "processed" } });
    expect((await inbox(doctor.token)).unreadCount).toBe(1);
  });

  it.each([
    ["a producer that may not send it", { source: "identity-service" }],
    ["an invalid payload", { data: { userIds: [] } }],
  ])(
    "rejects an event from %s without storing it, and keeps consuming",
    async (_, change) => {
      const doctor = await user();
      const bad = { ...event({ userIds: [doctor.userId] }), ...change };

      const rejected = await deliver(bad);
      const next = await deliver(event({ userIds: [doctor.userId] }));

      expect(rejected).toEqual({ status: 422, body: { result: "rejected" } });
      expect(next.body).toEqual({ result: "processed" });
      expect((await inbox(doctor.token)).items).toHaveLength(1);
    },
  );

  it("ignores a type named like an object built-in", async () => {
    const doctor = await user();
    const res = await deliver({
      ...event({ userIds: [doctor.userId] }),
      type: "constructor",
    });

    expect(res).toEqual({ status: 200, body: { result: "ignored" } });
  });

  it("rejects a push body that is not an event", async () => {
    const res = await call(
      "POST",
      "/internal/events",
      { message: { data: Buffer.from("not json").toString("base64") } },
      { headers: internal("member-service") },
    );

    expect(res).toEqual({ status: 422, body: { result: "rejected" } });
  });

  it("rejects an event without an internal caller", async () => {
    const doctor = await user();

    const res = await deliver(event({ userIds: [doctor.userId] }), "");

    expect(res.status).toBe(401);
    expect((await inbox(doctor.token)).items).toEqual([]);
  });
});

describe("schema", () => {
  it("stores every notification type the contract accepts", () => {
    expect(notificationTypeEnum.enumValues).toEqual(NotificationType.options);
  });
});

describe("events-prune job", () => {
  it("forgets processed events older than the retention, keeping recent ones", async () => {
    const doctor = await user();
    const old = event({ userIds: [doctor.userId] });
    await deliver(old);
    await db.execute(
      sql`update processed_events set processed_at = now() - interval '31 days' where event_id = ${old.id}`,
    );
    await deliver(event({ userIds: [doctor.userId] }));

    const res = await call("POST", "/internal/jobs/events-prune", undefined, {
      headers: internal("scheduler"),
    });

    expect(res.body).toEqual({ processedEvents: 1, outbox: 0 });
    expect((await inbox(doctor.token)).items).toHaveLength(2);
  });
});

describe("inbox and devices", () => {
  it("needs a signed-in user", async () => {
    expect((await call("GET", "/v1/me/notifications")).status).toBe(401);
  });

  it("marks only the caller's own notifications read", async () => {
    const a = await user();
    const b = await user();
    await deliver(event({ userIds: [a.userId, b.userId] }));
    await deliver(event({ userIds: [a.userId] }));
    const [first] = (await inbox(a.token)).items;

    const one = await call(
      "POST",
      "/v1/me/notifications/read",
      { notificationIds: [first.notificationId] },
      { token: a.token },
    );
    expect(one.body.unreadCount).toBe(1);

    const all = await call(
      "POST",
      "/v1/me/notifications/read",
      {},
      {
        token: a.token,
      },
    );
    expect(all.body.unreadCount).toBe(0);
    expect((await inbox(b.token)).unreadCount).toBe(1);
  });

  it("logs a token moving between accounts even when both register it at once", async () => {
    const a = await user();
    const b = await user();

    await Promise.all([device(a.token, 7), device(b.token, 7)]);

    expect(moves()).toHaveLength(1);
  });

  it("keeps a user's 10 most recent devices", async () => {
    const doctor = await user();
    for (let n = 1; n <= 11; n++) await device(doctor.token, n);

    await deliver(event({ userIds: [doctor.userId] }));

    expect(pushes).toHaveLength(10);
    expect(pushes.map((p) => p.to)).not.toContain(
      "ExponentPushToken[device-1]",
    );
  });

  it("moves a phone's token to whoever signs in last, and forgets it on sign-out", async () => {
    const a = await user();
    const b = await user();
    await device(a.token);
    expect((await device(b.token)).status).toBe(204);

    await deliver(event({ userIds: [a.userId] }));
    expect(pushes).toEqual([]);

    const out = await call(
      "DELETE",
      "/v1/me/devices",
      { token: "ExponentPushToken[device-1]" },
      { token: b.token },
    );
    expect(out.status).toBe(204);
    await deliver(event({ userIds: [b.userId] }));
    expect(pushes).toEqual([]);
  });
});
