import type { Logger } from "@repo/service-kit";
import { z } from "zod";

export type PushMessage = {
  to: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
};

/** Returns the tokens Expo reports as no longer registered, so they can be forgotten. */
export interface PushSender {
  send(messages: PushMessage[]): Promise<{ invalidTokens: string[] }>;
}

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const CHUNK = 100;
const TIMEOUT_MS = 5000;

const ExpoResponse = z.object({
  data: z.array(
    z.object({
      status: z.enum(["ok", "error"]),
      details: z.object({ error: z.string().optional() }).optional(),
    }),
  ),
});

/** Each chunk fails on its own, so one timeout or bad response never drops the other chunks. */
export const expoPush = (opts: {
  accessToken?: string;
  logger: Logger;
  fetch?: typeof fetch;
}): PushSender => {
  const send = opts.fetch ?? fetch;
  const sendChunk = async (chunk: PushMessage[]) => {
    const res = await send(EXPO_PUSH_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        ...(opts.accessToken
          ? { authorization: `Bearer ${opts.accessToken}` }
          : {}),
      },
      body: JSON.stringify(chunk.map((m) => ({ ...m, sound: "default" }))),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      opts.logger.warn({ status: res.status }, "expo push rejected");
      return [];
    }
    const parsed = ExpoResponse.safeParse(await res.json());
    if (!parsed.success || parsed.data.data.length !== chunk.length) {
      opts.logger.warn("expo push response not understood");
      return [];
    }
    return chunk
      .filter(
        (_, j) => parsed.data.data[j]?.details?.error === "DeviceNotRegistered",
      )
      .map((m) => m.to);
  };

  return {
    async send(messages) {
      const invalidTokens: string[] = [];
      for (let i = 0; i < messages.length; i += CHUNK) {
        try {
          invalidTokens.push(
            ...(await sendChunk(messages.slice(i, i + CHUNK))),
          );
        } catch (err) {
          opts.logger.warn({ err }, "expo push failed");
        }
      }
      return { invalidTokens };
    },
  };
};

export const logPush = (logger: Logger): PushSender => ({
  async send(messages) {
    logger.info({ count: messages.length }, "push skipped (log transport)");
    return { invalidTokens: [] };
  },
});
