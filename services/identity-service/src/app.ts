import {
  createEventConsumer,
  createOutboxPublisher,
  mountEventRoutes,
} from "@repo/events";
import { createService } from "@repo/service-kit";
import { authController } from "./modules/auth/controller";
import { hubsController } from "./modules/hubs/controller";
import { usersController } from "./modules/users/controller";
import { createGuards, SERVICE, type IdentityAppDeps } from "./shared/http";

export const buildApp = (deps: IdentityAppDeps) => {
  const app = createService({
    name: SERVICE,
    logger: deps.logger,
    docs: deps.docs,
    ready: async () => {
      await deps.db.execute("select 1");
    },
  });
  const guards = createGuards(deps);

  const publisher = createOutboxPublisher({
    db: deps.db,
    transport: deps.transport,
    topic: `${SERVICE}-events`,
    logger: deps.logger,
  });
  const consumer = createEventConsumer({
    db: deps.db,
    logger: deps.logger,
    handlers: {},
  });
  mountEventRoutes(app, {
    internalAuth: guards.internalAuth,
    consumer,
    publisher,
  });

  authController(app, deps, guards);
  usersController(app, deps, guards);
  hubsController(app, deps, guards);

  return { app, publisher };
};
