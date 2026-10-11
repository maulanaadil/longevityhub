import { createRoute, z } from "@hono/zod-openapi";
import {
  AcceptInvitationRequest,
  AssignRoleRequest,
  CreateHubRequest,
  HubView,
  MeResponse,
  MfaEnrollResponse,
  MfaVerifyRequest,
  ReasonRequest,
  RefreshRequest,
  ResetLinkResponse,
  ResetPasswordRequest,
  Role,
  SignInRequest,
  SignUpRequest,
  StaffInvitationRequest,
  StaffInvitationResponse,
  StaffUserView,
  TokenResponse,
  UpdateHubRequest,
} from "@repo/contracts";
import {
  actionContext,
  authenticate,
  bearerSecurity,
  createJwtVerifier,
  createService,
  errorResponses,
  getPrincipal,
  idempotency,
  jsonBody,
  jsonContent,
  parseIfMatch,
  requireInternal,
  requireRoles,
  setEtag,
  type Db,
  type FieldCipher,
  type Logger,
} from "@repo/service-kit";
import {
  createEventConsumer,
  createOutboxPublisher,
  mountEventRoutes,
  type EventTransport,
} from "@repo/events";
import { systemContext } from "@repo/service-kit";
import {
  effectiveAssignments,
  getUserOrThrow,
  toMe,
} from "./services/accounts";
import * as accounts from "./services/accounts";
import * as admin from "./services/admin";
import type { SigningKeys } from "./domain/keys";

export const SERVICE = "identity-service";

export interface IdentityAppDeps {
  db: Db;
  logger: Logger;
  keys: SigningKeys;
  mfaCipher: FieldCipher;
  transport: EventTransport;
  issuer: string;
  audience: string;
  accessTtlSec: number;
  refreshTtlDays: number;
  internalAuth: {
    mode: "google" | "dev";
    audience?: string;
    allowedCallers: string[];
  };
  docs: boolean;
}

const UserIdParam = z.object({ id: z.uuid() });

export const buildApp = (deps: IdentityAppDeps) => {
  const app = createService({
    name: SERVICE,
    logger: deps.logger,
    docs: deps.docs,
    ready: async () => {
      await deps.db.execute("select 1");
    },
  });
  const accountDeps: accounts.AccountDeps = {
    db: deps.db,
    keys: deps.keys,
    mfaCipher: deps.mfaCipher,
    issuer: deps.issuer,
    audience: deps.audience,
    accessTtlSec: deps.accessTtlSec,
    refreshTtlDays: deps.refreshTtlDays,
  };
  const verify = createJwtVerifier({
    issuer: deps.issuer,
    audience: deps.audience,
    jwks: deps.keys.jwks,
  });
  const auth = authenticate(verify);
  const authMfaPending = authenticate(verify, { allowMfaPending: true });
  const internalAuth = requireInternal(deps.internalAuth);
  const idem = idempotency(deps.db);
  const ctx = (c: Parameters<typeof actionContext>[0]) =>
    actionContext(c, SERVICE);
  const userAgent = (c: {
    req: { header: (n: string) => string | undefined };
  }) => c.req.header("user-agent");

  const publisher = createOutboxPublisher({
    db: deps.db,
    transport: deps.transport,
    topic: `${SERVICE}-events`,
    logger: deps.logger,
  });
  // member-service events (push subscription identity--member-service)
  const sys = systemContext(SERVICE);
  const consumer = createEventConsumer({
    db: deps.db,
    logger: deps.logger,
    handlers: {
      "registration.created.v1": async (_tx, e) => {
        await admin.linkProfile(
          deps.db,
          { ...sys, requestId: e.id },
          e.data.userId,
          e.data.profileId,
        );
      },
      "profile.account_linked.v1": async (_tx, e) => {
        await admin.linkProfile(
          deps.db,
          { ...sys, requestId: e.id },
          e.data.userId,
          e.data.profileId,
        );
      },
      "registration.rejected.v1": async (_tx, e) => {
        if (!e.data.userId) return;
        const user = await getUserOrThrow(deps.db, e.data.userId);
        if (user.status === "NONAKTIF") return;
        await admin.setAccountStatus(
          deps.db,
          { ...sys, requestId: e.id },
          e.data.userId,
          "deactivate",
          e.data.reasonCode === "DUPLIKAT"
            ? "Pendaftaran duplikat; gunakan akun lama"
            : "Pendaftaran ditolak",
        );
      },
    },
  });
  mountEventRoutes(app, { internalAuth, consumer, publisher });

  app.get("/.well-known/jwks.json", (c) => {
    c.header("cache-control", "public, max-age=600");
    return c.json(deps.keys.jwks);
  });

  app.use("/v1/auth/sign-up", idem);
  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/auth/sign-up",
      tags: ["auth"],
      summary: "Member public sign-up (phone + password, email optional)",
      request: jsonBody(SignUpRequest),
      responses: {
        201: jsonContent(TokenResponse, "Signed up and signed in"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const body = c.req.valid("json");
      const tokens = await accounts.signUpMember(accountDeps, ctx(c), {
        ...body,
        userAgent: userAgent(c),
      });
      return c.json(tokens, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/auth/sign-in",
      tags: ["auth"],
      summary: "Sign in with phone or email + password (+ TOTP for staff)",
      request: jsonBody(SignInRequest),
      responses: { 200: jsonContent(TokenResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await accounts.signIn(accountDeps, ctx(c), {
          ...c.req.valid("json"),
          userAgent: userAgent(c),
        }),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/auth/refresh",
      tags: ["auth"],
      summary: "Rotate refresh token and get a new access token",
      request: jsonBody(RefreshRequest),
      responses: { 200: jsonContent(TokenResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await accounts.refresh(
          accountDeps,
          c.req.valid("json").refreshToken,
          userAgent(c),
        ),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/auth/sign-out",
      tags: ["auth"],
      request: jsonBody(RefreshRequest),
      responses: { 204: { description: "Signed out" }, ...errorResponses },
    }),
    async (c) => {
      await accounts.signOut(accountDeps, c.req.valid("json").refreshToken);
      return c.body(null, 204);
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/auth/accept-invitation",
      tags: ["auth"],
      summary: "Staff accepts invitation and sets a password",
      request: jsonBody(AcceptInvitationRequest),
      responses: {
        200: jsonContent(z.object({ userId: z.uuid() })),
        ...errorResponses,
      },
    }),
    async (c) => {
      const { token, password } = c.req.valid("json");
      return c.json(
        await accounts.acceptInvitation(accountDeps, ctx(c), token, password),
        200,
      );
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/auth/reset-password",
      tags: ["auth"],
      summary: "Set a new password with a staff-issued reset link",
      request: jsonBody(ResetPasswordRequest),
      responses: {
        204: { description: "Password changed" },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { token, newPassword } = c.req.valid("json");
      await accounts.resetPassword(accountDeps, ctx(c), token, newPassword);
      return c.body(null, 204);
    },
  );

  app.use("/v1/auth/mfa/*", authMfaPending);
  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/auth/mfa/enroll",
      tags: ["auth"],
      security: bearerSecurity,
      summary: "Start TOTP enrollment (staff)",
      responses: { 200: jsonContent(MfaEnrollResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await accounts.enrollMfa(accountDeps, ctx(c), getPrincipal(c).userId),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/auth/mfa/verify",
      tags: ["auth"],
      security: bearerSecurity,
      summary: "Confirm TOTP enrollment; returns MFA-verified tokens",
      request: jsonBody(MfaVerifyRequest),
      responses: { 200: jsonContent(TokenResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await accounts.verifyMfa(
          accountDeps,
          ctx(c),
          getPrincipal(c).userId,
          c.req.valid("json").code,
          userAgent(c),
        ),
        200,
      ),
  );

  app.use("/v1/users/me", authMfaPending);
  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/users/me",
      tags: ["users"],
      security: bearerSecurity,
      responses: { 200: jsonContent(MeResponse), ...errorResponses },
    }),
    async (c) => {
      const userId = getPrincipal(c).userId;
      const user = await getUserOrThrow(deps.db, userId);
      return c.json(
        toMe(user, await effectiveAssignments(deps.db, userId)),
        200,
      );
    },
  );

  app.use("/v1/users", auth);
  app.use("/v1/users/*", async (c, next) =>
    c.req.path === "/v1/users/me" ? next() : auth(c, next),
  );
  app.use("/v1/users/invitations", idem);

  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/users",
      tags: ["users"],
      security: bearerSecurity,
      middleware: [requireRoles("SUPER_ADMIN_IT", "HUB_LEAD")],
      request: {
        query: z.object({ hubId: z.uuid().optional(), role: Role.optional() }),
      },
      responses: {
        200: jsonContent(z.object({ items: z.array(StaffUserView) })),
        ...errorResponses,
      },
    }),
    async (c) =>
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

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/users/invitations",
      tags: ["users"],
      security: bearerSecurity,
      middleware: [requireRoles("SUPER_ADMIN_IT", "HUB_LEAD")],
      summary: "Invite a staff member (link shared manually in Phase 1)",
      request: jsonBody(StaffInvitationRequest),
      responses: {
        201: jsonContent(StaffInvitationResponse),
        ...errorResponses,
      },
    }),
    async (c) =>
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

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/users/{id}/roles",
      tags: ["users"],
      security: bearerSecurity,
      middleware: [requireRoles("SUPER_ADMIN_IT", "HUB_LEAD")],
      request: { params: UserIdParam, ...jsonBody(AssignRoleRequest) },
      responses: {
        201: jsonContent(z.object({ assignmentId: z.uuid() })),
        ...errorResponses,
      },
    }),
    async (c) => {
      const a = await admin.assignRole(
        deps.db,
        ctx(c),
        getPrincipal(c),
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json({ assignmentId: a.id }, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/v1/users/{id}/roles/{assignmentId}",
      tags: ["users"],
      security: bearerSecurity,
      middleware: [requireRoles("SUPER_ADMIN_IT")],
      request: { params: z.object({ id: z.uuid(), assignmentId: z.uuid() }) },
      responses: { 204: { description: "Revoked" }, ...errorResponses },
    }),
    async (c) => {
      const { id, assignmentId } = c.req.valid("param");
      await admin.revokeRole(deps.db, ctx(c), id, assignmentId);
      return c.body(null, 204);
    },
  );

  for (const action of ["deactivate", "reactivate", "unlock"] as const) {
    app.openapi(
      createRoute({
        method: "post",
        path: `/v1/users/{id}/${action}`,
        tags: ["users"],
        security: bearerSecurity,
        middleware: [requireRoles("SUPER_ADMIN_IT")],
        request: { params: UserIdParam, ...jsonBody(ReasonRequest) },
        responses: { 204: { description: "Done" }, ...errorResponses },
      }),
      async (c) => {
        await admin.setAccountStatus(
          deps.db,
          ctx(c),
          c.req.valid("param").id,
          action,
          c.req.valid("json").reason,
        );
        return c.body(null, 204);
      },
    );
  }

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/users/{id}/password-reset-link",
      tags: ["users"],
      security: bearerSecurity,
      middleware: [requireRoles("SUPER_ADMIN_IT")],
      summary:
        "Staff-assisted password reset link (members: via member-service)",
      request: { params: UserIdParam },
      responses: { 201: jsonContent(ResetLinkResponse), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await accounts.createPasswordResetToken(
          accountDeps,
          ctx(c),
          c.req.valid("param").id,
        ),
        201,
      ),
  );

  app.use("/v1/sessions/*", auth);
  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/sessions/{id}/revoke-all",
      tags: ["users"],
      security: bearerSecurity,
      middleware: [requireRoles("SUPER_ADMIN_IT")],
      request: { params: UserIdParam },
      responses: { 204: { description: "Revoked" }, ...errorResponses },
    }),
    async (c) => {
      await admin.revokeSessions(deps.db, ctx(c), c.req.valid("param").id);
      return c.body(null, 204);
    },
  );

  const optionalAuth = authenticate(verify, {
    optional: true,
    allowMfaPending: true,
  });
  app.openapi(
    createRoute({
      method: "get",
      path: "/v1/hubs",
      tags: ["hubs"],
      summary: "Active hubs (public: hub picker in registration)",
      middleware: [optionalAuth],
      request: {
        query: z.object({
          includeInactive: z.enum(["true", "false"]).optional(),
        }),
      },
      responses: {
        200: jsonContent(z.object({ items: z.array(HubView) })),
        ...errorResponses,
      },
    }),
    async (c) => {
      const p = c.get("principal");
      const includeInactive =
        c.req.valid("query").includeInactive === "true" &&
        !!p?.roles.includes("SUPER_ADMIN_IT");
      return c.json(
        { items: await admin.listHubs(deps.db, { includeInactive }) },
        200,
      );
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/v1/hubs",
      tags: ["hubs"],
      security: bearerSecurity,
      middleware: [auth, requireRoles("SUPER_ADMIN_IT"), idem],
      request: jsonBody(CreateHubRequest),
      responses: { 201: jsonContent(HubView), ...errorResponses },
    }),
    async (c) => {
      const hub = await admin.createHub(deps.db, ctx(c), c.req.valid("json"));
      setEtag(c, hub.version);
      return c.json(hub, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/v1/hubs/{id}",
      tags: ["hubs"],
      security: bearerSecurity,
      middleware: [auth, requireRoles("SUPER_ADMIN_IT")],
      request: {
        params: z.object({ id: z.uuid() }),
        ...jsonBody(UpdateHubRequest),
      },
      responses: { 200: jsonContent(HubView), ...errorResponses },
    }),
    async (c) => {
      const hub = await admin.updateHub(
        deps.db,
        ctx(c),
        c.req.valid("param").id,
        parseIfMatch(c),
        c.req.valid("json"),
      );
      setEtag(c, hub.version);
      return c.json(hub, 200);
    },
  );

  app.get("/internal/hubs", internalAuth, async (c) =>
    c.json({ items: await admin.listHubs(deps.db, { includeInactive: true }) }),
  );

  app.get("/internal/users/:id", internalAuth, async (c) => {
    const user = await getUserOrThrow(deps.db, c.req.param("id"));
    return c.json(toMe(user, await effectiveAssignments(deps.db, user.id)));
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
      await accounts.createPasswordResetToken(
        accountDeps,
        ctx(c),
        c.req.param("id"),
      ),
      201,
    ),
  );

  return { app, publisher };
};
