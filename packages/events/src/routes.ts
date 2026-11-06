import type { ServiceApp } from "@repo/service-kit";
import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "@repo/service-kit";
import { decodePushBody, type EventConsumer } from "./consumer";
import type { OutboxPublisher } from "./publisher";

/**
 * Mounts `POST /internal/events` (Pub/Sub push endpoint) and, for services with an outbox,
 * `POST /internal/jobs/outbox-sweep` (Cloud Scheduler backup for the after-commit publisher).
 */
export const mountEventRoutes = (
  app: ServiceApp,
  opts: {
    internalAuth: MiddlewareHandler<AppEnv>;
    consumer?: EventConsumer;
    publisher?: OutboxPublisher;
  },
) => {
  app.post("/internal/events", opts.internalAuth, async (c) => {
    if (!opts.consumer) return c.json({ result: "ignored" });
    const envelope = decodePushBody(await c.req.json());
    const result = await opts.consumer(envelope);
    return c.json({ result });
  });

  const { publisher } = opts;
  if (!publisher) return;
  app.post("/internal/jobs/outbox-sweep", opts.internalAuth, async (c) => {
    const published = await publisher.publishPending();
    return c.json({ published });
  });
};
