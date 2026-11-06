import { describe, expect, it } from "vitest";
import { createLogger } from "@repo/service-kit";
import { expoPush, type PushMessage } from "../src/modules/notifications/push";

const logger = createLogger({ service: "push-test", level: "silent" });

const message = (n: number): PushMessage => ({
  to: `ExponentPushToken[${n}]`,
  title: "Judul",
  body: "Isi",
  data: {},
});

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const sender = (respond: (call: number) => Promise<Response>) => {
  let calls = 0;
  const fake: typeof fetch = () => respond(calls++);
  return expoPush({ logger, fetch: fake });
};

describe("expoPush", () => {
  it("returns tokens Expo reports as DeviceNotRegistered", async () => {
    const push = sender(async () =>
      reply({
        data: [
          { status: "ok" },
          { status: "error", details: { error: "DeviceNotRegistered" } },
        ],
      }),
    );

    expect(await push.send([message(1), message(2)])).toEqual({
      invalidTokens: ["ExponentPushToken[2]"],
    });
  });

  it("ignores a response that does not match the request", async () => {
    const push = sender(async () =>
      reply({
        data: [{ status: "error", details: { error: "DeviceNotRegistered" } }],
      }),
    );

    expect(await push.send([message(1), message(2)])).toEqual({
      invalidTokens: [],
    });
  });

  it("keeps sending the next chunk when one fails", async () => {
    const messages = Array.from({ length: 101 }, (_, i) => message(i));
    const push = sender(async (call) => {
      if (call === 0) throw new Error("timeout");
      return reply({
        data: [{ status: "error", details: { error: "DeviceNotRegistered" } }],
      });
    });

    expect(await push.send(messages)).toEqual({
      invalidTokens: ["ExponentPushToken[100]"],
    });
  });

  it("treats a rejected request as nothing to forget", async () => {
    const push = sender(async () => reply({ errors: [] }, 400));

    expect(await push.send([message(1)])).toEqual({ invalidTokens: [] });
  });
});
