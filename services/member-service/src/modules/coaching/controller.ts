import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import type { MemberDeps } from "../../shared/data";
import { ctx } from "../../shared/http";
import * as routes from "./routes";
import * as coaching from "./service";

export const coachingController = (app: ServiceApp, deps: MemberDeps) => {
  app.openapi(routes.coachingOptions, async (c) =>
    c.json(await coaching.coachingOptions(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(routes.bookCoaching, async (c) =>
    c.json(
      await coaching.bookCoaching(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("json"),
      ),
      200,
    ),
  );
};
