import type { Logger } from "@repo/service-kit";
import {
  httpTransport,
  logTransport,
  pubSubTransport,
  type EventTransport,
} from "./transport";

export * from "./consumer";
export * from "./publisher";
export * from "./routes";
export * from "./transport";

/** Picks the transport from env: `pubsub` (prod/emulator), `http` (local direct push), `log` (drop). */
export const transportFromEnv = (
  env: {
    EVENT_TRANSPORT: "pubsub" | "http" | "log";
    GCP_PROJECT_ID?: string;
    EVENT_HTTP_SUBSCRIBERS?: string;
  },
  logger: Logger,
): EventTransport => {
  switch (env.EVENT_TRANSPORT) {
    case "pubsub":
      if (!env.GCP_PROJECT_ID)
        throw new Error(
          "GCP_PROJECT_ID is required for EVENT_TRANSPORT=pubsub",
        );
      return pubSubTransport({ projectId: env.GCP_PROJECT_ID });
    case "http":
      return httpTransport({
        subscribers: (env.EVENT_HTTP_SUBSCRIBERS ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        logger,
      });
    default:
      return logTransport(logger);
  }
};
