import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import type { MemberDeps } from "../../shared/data";
import { ctx } from "../../shared/http";
import * as routes from "./routes";
import * as programs from "./service";

export const programController = (app: ServiceApp, deps: MemberDeps) => {
  app.openapi(routes.myProgram, async (c) =>
    c.json(await programs.myProgram(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(routes.decideProgram, async (c) =>
    c.json(
      await programs.decideProgram(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("json"),
      ),
      200,
    ),
  );

  app.openapi(routes.coachOptions, async (c) =>
    c.json(await programs.coachOptions(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(routes.chooseCoach, async (c) =>
    c.json(
      await programs.chooseCoach(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("json").coachUserId,
      ),
      200,
    ),
  );

  app.openapi(routes.listPrograms, async (c) =>
    c.json(
      await programs.listPrograms(deps, getPrincipal(c), c.req.valid("query")),
      200,
    ),
  );

  app.openapi(routes.programDetail, async (c) =>
    c.json(
      await programs.programDetail(
        deps,
        getPrincipal(c),
        c.req.valid("param").programId,
      ),
      200,
    ),
  );

  app.openapi(routes.submitVersion, async (c) =>
    c.json(
      await programs.submitVersion(
        deps,
        ctx(c),
        getPrincipal(c),
        c.req.valid("param").programId,
        c.req.valid("json"),
      ),
      201,
    ),
  );

  app.openapi(routes.scheduleImplementation, async (c) =>
    c.json(
      await programs.scheduleImplementation(
        deps,
        ctx(c),
        getPrincipal(c),
        c.req.valid("param").programId,
        c.req.valid("json"),
      ),
      200,
    ),
  );
};
