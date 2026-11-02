import type { Logger } from "@repo/service-kit";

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

type Ticket = { status: "ok" | "error"; details?: { error?: string } };

export const expoPush = (opts: {
  accessToken?: string;
  logger: Logger;
}): PushSender => ({
  async send(messages) {
    const invalidTokens: string[] = [];
    for (let i = 0; i < messages.length; i += CHUNK) {
      const chunk = messages.slice(i, i + CHUNK);
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          ...(opts.accessToken
            ? { authorization: `Bearer ${opts.accessToken}` }
            : {}),
        },
        body: JSON.stringify(chunk.map((m) => ({ ...m, sound: "default" }))),
      });
      if (!res.ok) {
        opts.logger.warn({ status: res.status }, "expo push rejected");
        continue;
      }
      const { data } = (await res.json()) as { data: Ticket[] };
      data.forEach((ticket, j) => {
        if (ticket.details?.error === "DeviceNotRegistered")
          invalidTokens.push(chunk[j]!.to);
      });
    }
    return { invalidTokens };
  },
});

export const logPush = (logger: Logger): PushSender => ({
  async send(messages) {
    logger.info({ count: messages.length }, "push skipped (log transport)");
    return { invalidTokens: [] };
  },
});
