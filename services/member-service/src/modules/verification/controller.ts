import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import type { MemberDeps } from "../../shared/data";
import { ctx } from "../../shared/http";
import * as registration from "../registration/service";
import * as routes from "./routes";

export const verificationController = (app: ServiceApp, deps: MemberDeps) => {
  app.openapi(routes.listQueue, async (c) =>
    c.json(
      await registration.listQueue(deps, getPrincipal(c), c.req.valid("query")),
      200,
    ),
  );

  app.openapi(routes.getForStaff, async (c) =>
    c.json(
      await registration.getForStaff(
        deps,
        getPrincipal(c),
        c.req.valid("param").profileId,
      ),
      200,
    ),
  );

  app.openapi(routes.verify, async (c) =>
    c.json(
      await registration.verify(
        deps,
        ctx(c),
        getPrincipal(c),
        c.req.valid("param").profileId,
        c.req.valid("json"),
      ),
      200,
    ),
  );

  app.openapi(routes.reject, async (c) =>
    c.json(
      await registration.reject(
        deps,
        ctx(c),
        getPrincipal(c),
        c.req.valid("param").profileId,
        c.req.valid("json").reason,
      ),
      200,
    ),
  );
};
