import { parseIfMatch, setEtag, type ServiceApp } from "@repo/service-kit";
import { ctx, type Guards, type IdentityAppDeps } from "../../shared/http";
import { hubRoutes } from "./routes";
import * as hubs from "./service";

export const hubsController = (
  app: ServiceApp,
  deps: IdentityAppDeps,
  guards: Guards,
) => {
  const routes = hubRoutes(guards);

  app.openapi(routes.listHubs, async (c) => {
    const p = c.get("principal");
    const includeInactive =
      c.req.valid("query").includeInactive === "true" &&
      !!p?.roles.includes("SUPER_ADMIN_IT");
    return c.json(
      { items: await hubs.listHubs(deps.db, { includeInactive }) },
      200,
    );
  });

  app.openapi(routes.createHub, async (c) => {
    const hub = await hubs.createHub(deps.db, ctx(c), c.req.valid("json"));
    setEtag(c, hub.version);
    return c.json(hub, 201);
  });

  app.openapi(routes.updateHub, async (c) => {
    const hub = await hubs.updateHub(
      deps.db,
      ctx(c),
      c.req.valid("param").id,
      parseIfMatch(c),
      c.req.valid("json"),
    );
    setEtag(c, hub.version);
    return c.json(hub, 200);
  });

  app.get("/internal/hubs", guards.internalAuth, async (c) =>
    c.json({ items: await hubs.listHubs(deps.db, { includeInactive: true }) }),
  );
};
