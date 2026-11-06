import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import type { MemberDeps } from "../../shared/data";
import { ctx } from "../../shared/http";
import * as routes from "./routes";
import * as community from "./service";

export const communityController = (app: ServiceApp, deps: MemberDeps) => {
  app.openapi(routes.listEvents, async (c) =>
    c.json(
      await community.listEvents(deps, getPrincipal(c), c.req.valid("query")),
      200,
    ),
  );

  app.openapi(routes.createEvents, async (c) =>
    c.json(
      await community.createEvents(
        deps,
        ctx(c),
        getPrincipal(c),
        c.req.valid("json"),
      ),
      201,
    ),
  );

  app.openapi(routes.createImageUpload, async (c) =>
    c.json(
      await community.createImageUpload(
        deps,
        getPrincipal(c),
        c.req.valid("json"),
      ),
      201,
    ),
  );

  app.openapi(routes.updateEvent, async (c) =>
    c.json(
      await community.updateEvent(
        deps,
        ctx(c),
        getPrincipal(c),
        c.req.valid("param").eventId,
        c.req.valid("json"),
      ),
      200,
    ),
  );

  app.openapi(routes.eventDetail, async (c) =>
    c.json(
      await community.eventDetail(
        deps,
        getPrincipal(c),
        c.req.valid("param").eventId,
      ),
      200,
    ),
  );

  app.openapi(routes.cancelEvent, async (c) =>
    c.json(
      await community.cancelEvent(
        deps,
        ctx(c),
        getPrincipal(c),
        c.req.valid("param").eventId,
      ),
      200,
    ),
  );

  app.openapi(routes.recordAttendance, async (c) =>
    c.json(
      await community.recordAttendance(
        deps,
        ctx(c),
        getPrincipal(c),
        c.req.valid("param").eventId,
        c.req.valid("json"),
      ),
      200,
    ),
  );

  app.openapi(routes.myEvents, async (c) =>
    c.json(await community.myEvents(deps, getPrincipal(c).userId), 200),
  );
};
