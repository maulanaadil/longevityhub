import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import type { MemberDeps } from "../../shared/data";
import { ctx } from "../../shared/http";
import * as routes from "./routes";
import { submitAgreements } from "./service";

export const agreementsController = (app: ServiceApp, deps: MemberDeps) => {
  app.openapi(routes.submitAgreements, async (c) =>
    c.json(
      await submitAgreements(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("json"),
      ),
      201,
    ),
  );
};
