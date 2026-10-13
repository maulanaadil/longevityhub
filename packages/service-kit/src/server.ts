import { serve, type ServerType } from "@hono/node-server";
import type { Hono } from "hono";
import type { Logger } from "./logger";

/** Starts the HTTP server and wires graceful shutdown (Cloud Run sends SIGTERM). */
export const startServer = (opts: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  app: Hono<any, any, any>;
  port: number;
  logger: Logger;
  onShutdown?: () => Promise<void>;
}): ServerType => {
  const server = serve({ fetch: opts.app.fetch, port: opts.port }, (info) => {
    opts.logger.info({ port: info.port }, "server listening");
  });
  const shutdown = async (signal: string) => {
    opts.logger.info({ signal }, "shutting down");
    server.close();
    try {
      await opts.onShutdown?.();
    } finally {
      process.exit(0);
    }
  };
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
  return server;
};
