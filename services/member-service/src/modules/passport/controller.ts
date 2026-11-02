import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import type { MemberDeps } from "../../shared/data";
import { ctx } from "../../shared/http";
import * as routes from "./routes";
import * as baseline from "./service";

export const passportController = (app: ServiceApp, deps: MemberDeps) => {
  app.openapi(routes.myBaseline, async (c) =>
    c.json(await baseline.myBaseline(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(routes.getBaseline, async (c) =>
    c.json(
      await baseline.getBaseline(
        deps,
        getPrincipal(c),
        c.req.valid("param").profileId,
      ),
      200,
    ),
  );

  app.openapi(routes.recordBaseline, async (c) => {
    const { profileId, domain } = c.req.valid("param");
    return c.json(
      await baseline.recordBaseline(
        deps,
        ctx(c),
        getPrincipal(c),
        profileId,
        domain,
        c.req.valid("json"),
      ),
      200,
    );
  });

  app.openapi(routes.validateBaseline, async (c) => {
    const { profileId, domain } = c.req.valid("param");
    return c.json(
      await baseline.validateBaseline(
        deps,
        ctx(c),
        getPrincipal(c),
        profileId,
        domain,
      ),
      200,
    );
  });
};
