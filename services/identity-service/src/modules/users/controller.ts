import { z } from "@hono/zod-openapi";
import { ReasonRequest, Role } from "@repo/contracts";
import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import { ctx, type Guards, type IdentityAppDeps } from "../../shared/http";
import * as accounts from "../auth/service";
import * as routes from "./routes";
import * as admin from "./service";

export const usersController = (
  app: ServiceApp,
  deps: IdentityAppDeps,
  { auth, authMfaPending, idem, internalAuth }: Guards,
) => {
  app.use("/v1/users/me", authMfaPending);
  app.openapi(routes.me, async (c) => {
    const userId = getPrincipal(c).userId;
    const user = await accounts.getUserOrThrow(deps.db, userId);
    return c.json(
      accounts.toMe(user, await accounts.effectiveAssignments(deps.db, userId)),
      200,
    );
  });

  app.use("/v1/users", auth);
  app.use("/v1/users/*", async (c, next) =>
    c.req.path === "/v1/users/me" ? next() : auth(c, next),
  );
  app.use("/v1/users/invitations", idem);

  app.openapi(routes.listStaff, async (c) =>
    c.json(
      {
        items: await admin.listStaff(
          deps.db,
          getPrincipal(c),
          c.req.valid("query"),
        ),
      },
      200,
    ),
  );

  app.openapi(routes.inviteStaff, async (c) =>
    c.json(
      await admin.inviteStaff(
        deps.db,
        ctx(c),
        getPrincipal(c),
        c.req.valid("json"),
      ),
      201,
    ),
  );

  app.openapi(routes.assignRole, async (c) => {
    const a = await admin.assignRole(
      deps.db,
      ctx(c),
      getPrincipal(c),
      c.req.valid("param").id,
      c.req.valid("json"),
    );
    return c.json({ assignmentId: a.id }, 201);
  });

  app.openapi(routes.revokeRole, async (c) => {
    const { id, assignmentId } = c.req.valid("param");
    await admin.revokeRole(deps.db, ctx(c), id, assignmentId);
    return c.body(null, 204);
  });

  for (const action of routes.ACCOUNT_ACTIONS) {
    app.openapi(routes.setAccountStatus(action), async (c) => {
      await admin.setAccountStatus(
        deps.db,
        ctx(c),
        c.req.valid("param").id,
        action,
        c.req.valid("json").reason,
      );
      return c.body(null, 204);
    });
  }

  app.openapi(routes.createPasswordResetLink, async (c) =>
    c.json(
      await accounts.createPasswordResetToken(
        deps,
        ctx(c),
        c.req.valid("param").id,
      ),
      201,
    ),
  );

  app.use("/v1/sessions/*", auth);
  app.openapi(routes.revokeSessions, async (c) => {
    await admin.revokeSessions(deps.db, ctx(c), c.req.valid("param").id);
    return c.body(null, 204);
  });

  app.get("/internal/staff", internalAuth, async (c) => {
    const query = z
      .object({ role: Role, hubId: z.uuid().optional() })
      .parse(c.req.query());
    return c.json({ items: await admin.staffWithRole(deps.db, query) });
  });

  app.get("/internal/users/:id", internalAuth, async (c) => {
    const user = await accounts.getUserOrThrow(deps.db, c.req.param("id"));
    return c.json(
      accounts.toMe(
        user,
        await accounts.effectiveAssignments(deps.db, user.id),
      ),
    );
  });

  app.post("/internal/users/:id/link-profile", internalAuth, async (c) => {
    const body = z.object({ profileId: z.uuid() }).parse(await c.req.json());
    await admin.linkProfile(deps.db, ctx(c), c.req.param("id"), body.profileId);
    return c.body(null, 204);
  });

  app.post("/internal/users/:id/deactivate", internalAuth, async (c) => {
    const body = ReasonRequest.parse(await c.req.json());
    await admin.setAccountStatus(
      deps.db,
      ctx(c),
      c.req.param("id"),
      "deactivate",
      body.reason,
    );
    return c.body(null, 204);
  });

  app.post("/internal/users/:id/password-reset-link", internalAuth, async (c) =>
    c.json(
      await accounts.createPasswordResetToken(deps, ctx(c), c.req.param("id")),
      201,
    ),
  );
};
