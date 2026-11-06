import { createEventConsumer, mountEventRoutes } from "@repo/events";
import type { EventEnvelope } from "@repo/contracts";
import {
  authenticate,
  createService,
  requireInternal,
  type InternalAuthOptions,
  type JwtVerifier,
} from "@repo/service-kit";
import { notificationsController } from "./modules/notifications/controller";
import { deliverPush, recordRequested } from "./modules/notifications/service";
import { SERVICE, type NotificationDeps } from "./shared/http";

export interface NotificationAppDeps extends NotificationDeps {
  verifier: JwtVerifier;
  internalAuth: InternalAuthOptions;
  docs: boolean;
}

export const buildApp = (deps: NotificationAppDeps) => {
  const app = createService({
    name: SERVICE,
    logger: deps.logger,
    docs: deps.docs,
    ready: async () => {
      await deps.db.execute("select 1");
    },
  });

  const consume = createEventConsumer({
    db: deps.db,
    logger: deps.logger,
    handlers: { "notification.requested.v1": recordRequested },
  });
  mountEventRoutes(app, {
    internalAuth: requireInternal(deps.internalAuth),
    consumer: async (envelope: EventEnvelope) => {
      const result = await consume(envelope);
      if (result === "processed") await deliverPush(deps, envelope.id);
      return result;
    },
  });

  app.use("/v1/*", authenticate(deps.verifier));
  notificationsController(app, deps);

  return app;
};
