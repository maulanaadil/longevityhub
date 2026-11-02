import { getPrincipal, hasAnyRole, type ServiceApp } from "@repo/service-kit";
import type { MemberDeps } from "../../shared/data";
import { ctx } from "../../shared/http";
import * as routes from "./routes";
import * as catalogue from "./service";

const seesInactivePackages = (c: Parameters<typeof getPrincipal>[0]) =>
  hasAnyRole(getPrincipal(c), ["SUPER_ADMIN_IT"]);

export const packagesController = (app: ServiceApp, deps: MemberDeps) => {
  app.openapi(routes.listPackages, async (c) =>
    c.json(
      await catalogue.listPackages(deps, {
        includeInactive:
          !!c.req.valid("query").includeInactive && seesInactivePackages(c),
      }),
      200,
    ),
  );

  app.openapi(routes.getPackage, async (c) =>
    c.json(
      await catalogue.getPackage(deps, c.req.valid("param").packageId, {
        includeInactive: seesInactivePackages(c),
      }),
      200,
    ),
  );

  app.openapi(routes.createPackage, async (c) =>
    c.json(
      await catalogue.createPackage(deps, ctx(c), c.req.valid("json")),
      201,
    ),
  );

  app.openapi(routes.updatePackage, async (c) =>
    c.json(
      await catalogue.updatePackage(
        deps,
        ctx(c),
        c.req.valid("param").packageId,
        c.req.valid("json"),
      ),
      200,
    ),
  );

  app.openapi(routes.deletePackage, async (c) => {
    await catalogue.deletePackage(deps, ctx(c), c.req.valid("param").packageId);
    return c.body(null, 204);
  });
};
