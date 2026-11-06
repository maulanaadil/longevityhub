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

/** Expo refuses a request mixing tokens of several projects and lists the tokens per project. */
const MixedProjects = z.object({
  errors: z
    .array(
      z.object({
        code: z.string(),
        details: z.record(z.string(), z.array(z.string())).optional(),
      }),
    )
    .min(1),
});

const projectGroups = (body: unknown) => {
  const parsed = MixedProjects.safeParse(body);
  if (!parsed.success) return null;
  const error = parsed.data.errors.find(
    (e) => e.code === "PUSH_TOO_MANY_EXPERIENCE_IDS",
  );
  return error?.details ? Object.values(error.details) : null;
};

/**
 * Each chunk fails on its own, so one timeout or bad response never drops the other chunks. A chunk
 * Expo refuses for mixing projects (a token registered from another Expo app) is resent per project,
 * so one foreign token cannot block everyone else's push.
 */
export const expoPush = (opts: {
  accessToken?: string;
  logger: Logger;
  fetch?: typeof fetch;
}): PushSender => {
  const send = opts.fetch ?? fetch;
  const sendChunk = async (
    chunk: PushMessage[],
    split = true,
  ): Promise<string[]> => {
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
      const groups = split
        ? projectGroups(await res.json().catch(() => null))
        : null;
      if (groups) {
        const invalid: string[] = [];
        for (const tokens of groups)
          invalid.push(
            ...(await sendChunk(
              chunk.filter((m) => tokens.includes(m.to)),
              false,
            )),
          );
        return invalid;
      }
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
