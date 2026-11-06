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

  it("resends per project when Expo refuses a chunk that mixes projects", async () => {
    const bodies: string[][] = [];
    const fake: typeof fetch = async (_url, init) => {
      const sent = (JSON.parse(String(init?.body)) as PushMessage[]).map(
        (m) => m.to,
      );
      bodies.push(sent);
      if (sent.length === 3)
        return reply(
          {
            errors: [
              {
                code: "PUSH_TOO_MANY_EXPERIENCE_IDS",
                message: "mixed projects",
                details: {
                  "@longevityhub/app": [message(1).to, message(3).to],
                  "@someone/other": [message(2).to],
                },
              },
            ],
          },
          400,
        );
      return reply({
        data: sent.map((to) =>
          to === message(3).to
            ? { status: "error", details: { error: "DeviceNotRegistered" } }
            : { status: "ok" },
        ),
      });
    };
    const push = expoPush({ logger, fetch: fake });

    expect(await push.send([message(1), message(2), message(3)])).toEqual({
      invalidTokens: [message(3).to],
    });
    expect(bodies).toEqual([
      [message(1).to, message(2).to, message(3).to],
      [message(1).to, message(3).to],
      [message(2).to],
    ]);
  });

  it("treats a rejected request as nothing to forget", async () => {
    const push = sender(async () => reply({ errors: [] }, 400));

    expect(await push.send([message(1)])).toEqual({ invalidTokens: [] });
  });
});
