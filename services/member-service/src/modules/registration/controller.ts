import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import type { MemberDeps } from "../../shared/data";
import { ctx } from "../../shared/http";
import * as documents from "./documents";
import * as routes from "./routes";
import * as registration from "./service";

export const registrationController = (app: ServiceApp, deps: MemberDeps) => {
  app.openapi(routes.register, async (c) =>
    c.json(
      await registration.register(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("json"),
      ),
      201,
    ),
  );

  app.openapi(routes.getMine, async (c) =>
    c.json(await registration.getMine(deps, getPrincipal(c).userId), 200),
  );

  app.openapi(routes.createDocumentUpload, async (c) =>
    c.json(
      await documents.createDocumentUpload(
        deps,
        getPrincipal(c).userId,
        c.req.valid("json"),
      ),
      201,
    ),
  );

  app.openapi(routes.confirmDocument, async (c) =>
    c.json(
      await documents.confirmDocument(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("param").documentId,
      ),
      200,
    ),
  );

  app.openapi(routes.reapply, async (c) =>
    c.json(
      await registration.reapply(deps, ctx(c), getPrincipal(c).userId),
      200,
    ),
  );
};
