import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import type { NotificationDeps } from "../../shared/http";
import * as routes from "./routes";
import * as inbox from "./service";

export const notificationsController = (
  app: ServiceApp,
  deps: NotificationDeps,
) => {
  app.openapi(routes.listMine, async (c) =>
    c.json(await inbox.listMine(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(routes.markRead, async (c) =>
    c.json(
      await inbox.markRead(
        deps,
        getPrincipal(c).userId,
        c.req.valid("json").notificationIds,
      ),
      200,
    ),
  );

  app.openapi(routes.registerDevice, async (c) => {
    await inbox.registerDevice(
      deps,
      getPrincipal(c).userId,
      c.req.valid("json"),
    );
    return c.body(null, 204);
  });

  app.openapi(routes.unregisterDevice, async (c) => {
    await inbox.unregisterDevice(
      deps,
      getPrincipal(c).userId,
      c.req.valid("json").token,
    );
    return c.body(null, 204);
  });
};
