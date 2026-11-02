import { getPrincipal, type ServiceApp } from "@repo/service-kit";
import {
  ctx,
  userAgent,
  type Guards,
  type IdentityAppDeps,
} from "../../shared/http";
import * as routes from "./routes";
import * as accounts from "./service";

export const authController = (
  app: ServiceApp,
  deps: IdentityAppDeps,
  { authMfaPending, idem }: Guards,
) => {
  app.get("/.well-known/jwks.json", (c) => {
    c.header("cache-control", "public, max-age=600");
    return c.json(deps.keys.jwks);
  });

  app.use("/v1/auth/sign-up", idem);
  app.openapi(routes.signUp, async (c) => {
    const body = c.req.valid("json");
    const tokens = await accounts.signUpMember(deps, ctx(c), {
      ...body,
      userAgent: userAgent(c),
    });
    return c.json(tokens, 201);
  });

  app.openapi(routes.signIn, async (c) =>
    c.json(
      await accounts.signIn(deps, ctx(c), {
        ...c.req.valid("json"),
        userAgent: userAgent(c),
      }),
      200,
    ),
  );

  app.openapi(routes.refresh, async (c) =>
    c.json(
      await accounts.refresh(
        deps,
        c.req.valid("json").refreshToken,
        userAgent(c),
      ),
      200,
    ),
  );

  app.openapi(routes.signOut, async (c) => {
    await accounts.signOut(deps, c.req.valid("json").refreshToken);
    return c.body(null, 204);
  });

  app.openapi(routes.acceptInvitation, async (c) => {
    const { token, password } = c.req.valid("json");
    return c.json(
      await accounts.acceptInvitation(deps, ctx(c), token, password),
      200,
    );
  });

  app.openapi(routes.resetPassword, async (c) => {
    const { token, newPassword } = c.req.valid("json");
    await accounts.resetPassword(deps, ctx(c), token, newPassword);
    return c.body(null, 204);
  });

  app.use("/v1/auth/mfa/*", authMfaPending);
  app.openapi(routes.enrollMfa, async (c) =>
    c.json(await accounts.enrollMfa(deps, ctx(c), getPrincipal(c).userId), 200),
  );

  app.openapi(routes.verifyMfa, async (c) =>
    c.json(
      await accounts.verifyMfa(
        deps,
        ctx(c),
        getPrincipal(c).userId,
        c.req.valid("json").code,
        userAgent(c),
      ),
      200,
    ),
  );
};
