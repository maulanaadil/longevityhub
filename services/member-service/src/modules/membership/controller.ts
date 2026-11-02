import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import type { MemberDeps } from "../../shared/data";
import { ctx } from "../../shared/http";
import * as routes from "./routes";
import * as membership from "./service";

export const membershipController = (app: ServiceApp, deps: MemberDeps) => {
  app.openapi(routes.savePassportData, async (c) =>
    c.json(
      await membership.savePassportData(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("json"),
      ),
      200,
    ),
  );

  app.openapi(routes.listCoaches, async (c) =>
    c.json(
      await membership.listCoaches(
        deps,
        getPrincipal(c),
        c.req.valid("query").hubId,
      ),
      200,
    ),
  );

  app.openapi(routes.listDoctors, async (c) =>
    c.json(
      await membership.listDoctors(
        deps,
        getPrincipal(c),
        c.req.valid("query").hubId,
      ),
      200,
    ),
  );

  app.openapi(routes.passportForPrint, async (c) =>
    c.json(
      await membership.passportForPrint(
        deps,
        getPrincipal(c),
        c.req.valid("param").passportId,
      ),
      200,
    ),
  );

  app.openapi(routes.completeOnboarding, async (c) =>
    c.json(
      await membership.completeOnboarding(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("json").version,
      ),
      200,
    ),
  );
};
