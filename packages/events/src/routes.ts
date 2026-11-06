import type { AppEnv, Db, ServiceApp } from "@repo/service-kit";
import type { MiddlewareHandler } from "hono";
import {
  decodePushBody,
  pruneProcessedEvents,
  type ConsumeResult,
  type EventConsumer,
} from "./consumer";
import { pruneOutbox, type OutboxPublisher } from "./publisher";

/**
 * Well past Pub/Sub's default 7-day retention, so pruning never lets a redelivery through. Keep topic
 * retention and subscription seeks under 30 days, or raise this.
 */
export const EVENT_LOG_RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Mounts `POST /internal/events` (Pub/Sub push endpoint) for services that consume events. A rejected
 * event answers 422 so Pub/Sub retries it into the subscription's dead-letter topic instead of losing it.
 * Also mounts
 * `POST /internal/jobs/outbox-sweep` for services with an outbox, and
 * `POST /internal/jobs/events-prune` (Cloud Scheduler, daily) for both.
 */
export const mountEventRoutes = (
  app: ServiceApp,
  opts: {
    db: Db;
    internalAuth: MiddlewareHandler<AppEnv>;
    consumer?: EventConsumer;
    publisher?: OutboxPublisher;
  },
) => {
  const { consumer, publisher } = opts;

  if (consumer)
    app.post("/internal/events", opts.internalAuth, async (c) => {
      const envelope = decodePushBody(await c.req.json().catch(() => null));
      if (!envelope) {
        c.var.logger.error("event rejected: undecodable push body");
        return c.json({ result: "rejected" satisfies ConsumeResult }, 422);
      }
      const result = await consumer(envelope);
      return c.json({ result }, result === "rejected" ? 422 : 200);
    });

  if (publisher)
    app.post("/internal/jobs/outbox-sweep", opts.internalAuth, async (c) => {
      const published = await publisher.publishPending();
      return c.json({ published });
    });

  app.post("/internal/jobs/events-prune", opts.internalAuth, async (c) => {
    const before = new Date(Date.now() - EVENT_LOG_RETENTION_DAYS * DAY_MS);
    const [processedEvents, outbox] = await Promise.all([
      consumer ? pruneProcessedEvents(opts.db, before) : 0,
      publisher ? pruneOutbox(opts.db, before) : 0,
    ]);
    return c.json({ processedEvents, outbox });
  });
};
