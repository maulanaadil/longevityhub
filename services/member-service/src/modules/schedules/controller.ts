import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import type { MemberDeps } from "../../shared/data";
import { ctx } from "../../shared/http";
import * as routes from "./routes";
import * as scheduling from "./service";

export const schedulesController = (app: ServiceApp, deps: MemberDeps) => {
  app.openapi(routes.pendingBaselines, async (c) =>
    c.json(await scheduling.pendingBaselines(deps, getPrincipal(c)), 200),
  );

  app.openapi(routes.listSchedules, async (c) =>
    c.json(
      await scheduling.listSchedules(
        deps,
        getPrincipal(c),
        c.req.valid("query"),
      ),
      200,
    ),
  );

  app.openapi(routes.createSchedule, async (c) =>
    c.json(
      await scheduling.createSchedule(
        deps,
        ctx(c),
        getPrincipal(c),
        c.req.valid("json"),
      ),
      201,
    ),
  );

  app.openapi(routes.updateSchedule, async (c) =>
    c.json(
      await scheduling.updateSchedule(
        deps,
        ctx(c),
        getPrincipal(c),
        c.req.valid("param").scheduleId,
        c.req.valid("json"),
      ),
      200,
    ),
  );

  app.openapi(routes.mySchedules, async (c) =>
    c.json(await scheduling.mySchedules(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(routes.screeningVisitOptions, async (c) =>
    c.json(
      await scheduling.screeningVisitOptions(
        deps,
        getPrincipal(c).userId,
        c.req.valid("query"),
      ),
      200,
    ),
  );

  app.openapi(routes.bookScreeningVisit, async (c) =>
    c.json(
      await scheduling.bookScreeningVisit(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("json"),
      ),
      200,
    ),
  );
};
