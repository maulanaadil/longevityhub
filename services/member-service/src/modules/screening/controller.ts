import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import type { MemberDeps } from "../../shared/data";
import { ctx } from "../../shared/http";
import * as routes from "./routes";
import * as screening from "./service";

export const screeningController = (app: ServiceApp, deps: MemberDeps) => {
  app.openapi(routes.submitHealthInfo, async (c) =>
    c.json(
      await screening.submitHealthInfo(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("json"),
      ),
      200,
    ),
  );

  app.openapi(routes.listScreenings, async (c) =>
    c.json(
      await screening.listScreenings(
        deps,
        getPrincipal(c),
        c.req.valid("query"),
      ),
      200,
    ),
  );

  app.openapi(routes.getScreening, async (c) =>
    c.json(
      await screening.getScreening(
        deps,
        getPrincipal(c),
        c.req.valid("param").screeningId,
      ),
      200,
    ),
  );

  app.openapi(routes.decide, async (c) =>
    c.json(
      await screening.decide(
        deps,
        ctx(c),
        getPrincipal(c),
        c.req.valid("param").screeningId,
        c.req.valid("json"),
      ),
      200,
    ),
  );
};
