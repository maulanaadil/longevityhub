import { mountEventRoutes } from "@repo/events";
import {
  authenticate,
  createService,
  requireInternal,
  type InternalAuthOptions,
  type JwtVerifier,
} from "@repo/service-kit";
import { notificationsController } from "./modules/notifications/controller";
import { notificationEvents } from "./modules/notifications/service";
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

  mountEventRoutes(app, {
    db: deps.db,
    internalAuth: requireInternal(deps.internalAuth),
    consumer: notificationEvents(deps),
  });

  app.use("/v1/*", authenticate(deps.verifier));
  notificationsController(app, deps);

  return app;
};
