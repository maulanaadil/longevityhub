import { Scalar } from "@scalar/hono-api-reference";
import { isStaffRole } from "@repo/contracts";
import {
  AppError,
  createService,
  problemResponse,
  type AppEnv,
  type JwtVerifier,
  type Logger,
  type Principal,
} from "@repo/service-kit";
import type { Context, MiddlewareHandler } from "hono";
import { createRateLimiter, rateLimit } from "./rate-limit";

export type UpstreamName = "identity" | "member" | "notification";

export interface GatewayDeps {
  logger: Logger;
  verifier: JwtVerifier;
  upstreams: Record<UpstreamName, string>;
  /** Adds service-to-service auth (Google ID token in production). Returns extra headers. */
  upstreamAuth?: (upstreamUrl: string) => Promise<Record<string, string>>;
  /** Injected in tests to call in-process apps. */
  fetch?: typeof fetch;
  docs: boolean;
  limits: {
    signUpPerHour: number;
    signInPerMinute: number;
    defaultPerMinute: number;
  };
  upstreamTimeoutMs?: number;
}

/** Route table: first matching prefix wins. Only `/v1/*` is exposed; `/internal/*` never is. */
const ROUTES: { prefix: string; upstream: UpstreamName }[] = [
  { prefix: "/v1/auth", upstream: "identity" },
  { prefix: "/v1/users", upstream: "identity" },
  { prefix: "/v1/hubs", upstream: "identity" },
  { prefix: "/v1/sessions", upstream: "identity" },
  { prefix: "/v1/me/registration", upstream: "member" },
  { prefix: "/v1/me/screening", upstream: "member" },
  { prefix: "/v1/me/agreements", upstream: "member" },
  { prefix: "/v1/me/invoices", upstream: "member" },
  { prefix: "/v1/invoices", upstream: "member" },
  { prefix: "/v1/me/passport-data", upstream: "member" },
  { prefix: "/v1/coaches", upstream: "member" },
  { prefix: "/v1/doctors", upstream: "member" },
  { prefix: "/v1/memberships", upstream: "member" },
  { prefix: "/v1/passports", upstream: "member" },
  { prefix: "/v1/schedules", upstream: "member" },
  { prefix: "/v1/me/schedules", upstream: "member" },
  { prefix: "/v1/me/onboarding", upstream: "member" },
  { prefix: "/v1/me/baseline", upstream: "member" },
  { prefix: "/v1/me/program", upstream: "member" },
  { prefix: "/v1/me/community-events", upstream: "member" },
  { prefix: "/v1/me/coaching", upstream: "member" },
  { prefix: "/v1/me/notifications", upstream: "notification" },
  { prefix: "/v1/me/devices", upstream: "notification" },
  { prefix: "/v1/programs", upstream: "member" },
  { prefix: "/v1/community-events", upstream: "member" },
  { prefix: "/v1/members", upstream: "member" },
  { prefix: "/v1/registrations", upstream: "member" },
  { prefix: "/v1/screenings", upstream: "member" },
  { prefix: "/v1/packages", upstream: "member" },
  { prefix: "/v1/payments/midtrans", upstream: "member" },
];

const MIDTRANS_NOTIFICATION = "/v1/payments/midtrans/notification";

const PUBLIC = new Set([
  "POST /v1/auth/sign-up",
  "POST /v1/auth/sign-in",
  "POST /v1/auth/refresh",
  "POST /v1/auth/sign-out",
  "POST /v1/auth/accept-invitation",
  "POST /v1/auth/reset-password",
  "GET /v1/hubs",
  `POST ${MIDTRANS_NOTIFICATION}`,
]);

/** Endpoints a staff user may call before finishing MFA enrollment. */
const MFA_PENDING_ALLOWED = ["/v1/auth/mfa/", "/v1/users/me", "/v1/me"];

const FORWARD_REQUEST_HEADERS = [
  "content-type",
  "accept",
  "idempotency-key",
  "if-match",
  "user-agent",
  "traceparent",
  "accept-language",
];
const FORWARD_RESPONSE_HEADERS = [
  "content-type",
  "etag",
  "idempotent-replayed",
  "retry-after",
  "cache-control",
];

const matchRoute = (path: string) =>
  ROUTES.find(
    (r) =>
      path === r.prefix ||
      path.startsWith(`${r.prefix}/`) ||
      path.startsWith(`${r.prefix}?`),
  );

export const buildGateway = (deps: GatewayDeps) => {
  const app = createService({
    name: "gateway",
    logger: deps.logger,
    docs: false,
  });
  const doFetch = deps.fetch ?? fetch;
  const limiter = createRateLimiter();
  const timeoutMs = deps.upstreamTimeoutMs ?? 10_000;

  const bearer = (c: Context) => {
    const h = c.req.header("authorization");
    return h?.startsWith("Bearer ") ? h.slice(7).trim() : undefined;
  };

  const edgeAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
    const isPublic =
      PUBLIC.has(`${c.req.method} ${c.req.path}`) ||
      (deps.docs &&
        c.req.method === "GET" &&
        (c.req.path === "/v1/openapi.json" || c.req.path === "/v1/docs"));
    const token = bearer(c);
    if (!token) {
      if (isPublic) return next();
      throw new AppError("UNAUTHENTICATED");
    }
    let principal: Principal;
    try {
      principal = await deps.verifier(token);
    } catch (err) {
      if (isPublic) return next(); // e.g. an expired token on /v1/auth/refresh
      throw err;
    }
    const staff = principal.roles.some(isStaffRole);
    if (
      staff &&
      !principal.mfa &&
      !MFA_PENDING_ALLOWED.some((p) => c.req.path.startsWith(p))
    ) {
      throw new AppError("MFA_ENROLLMENT_REQUIRED");
    }
    c.set("principal", principal);
    await next();
  };

  const callUpstream = async (
    c: Context<AppEnv>,
    upstream: UpstreamName,
    path: string,
    init: { method: string; body?: ArrayBuffer; search?: string },
  ) => {
    const base = deps.upstreams[upstream];
    const url = `${base}${path}${init.search ?? ""}`;
    const headers: Record<string, string> = {
      "x-request-id": c.get("requestId"),
      "x-forwarded-for": c.req.header("x-forwarded-for") ?? "",
    };
    for (const h of FORWARD_REQUEST_HEADERS) {
      const v = c.req.header(h);
      if (v) headers[h] = v;
    }
    const token = bearer(c);
    const serviceAuth = (await deps.upstreamAuth?.(base)) ?? {};
    if (token) {
      // With Cloud Run IAM the Authorization header carries the Google ID token,
      // so the user's token travels in X-User-Authorization.
      headers["x-user-authorization"] = `Bearer ${token}`;
      if (!serviceAuth.authorization) headers.authorization = `Bearer ${token}`;
    }
    Object.assign(headers, serviceAuth);
    try {
      return await doFetch(url, {
        method: init.method,
        headers,
        body: init.body && init.body.byteLength > 0 ? init.body : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      c.get("logger").error({ err, upstream, path }, "upstream call failed");
      throw new AppError("UPSTREAM_UNAVAILABLE");
    }
  };

  const relay = async (res: Response) => {
    const headers = new Headers();
    for (const h of FORWARD_RESPONSE_HEADERS) {
      const v = res.headers.get(h);
      if (v) headers.set(h, v);
    }
    return new Response(res.status === 204 ? null : await res.arrayBuffer(), {
      status: res.status,
      headers,
    });
  };

  app.use(
    "/v1/auth/sign-up",
    rateLimit(limiter, {
      name: "sign-up",
      limit: deps.limits.signUpPerHour,
      windowMs: 3_600_000,
    }),
  );
  app.use(
    "/v1/auth/sign-in",
    rateLimit(limiter, {
      name: "sign-in",
      limit: deps.limits.signInPerMinute,
      windowMs: 60_000,
    }),
  );
  app.use("/v1/*", edgeAuth);
  const defaultLimit = rateLimit(limiter, {
    name: "default",
    limit: deps.limits.defaultPerMinute,
    windowMs: 60_000,
    key: "user",
  });
  // Midtrans posts from a few shared IPs and is authenticated by its signature; a spoofed X-Forwarded-For must not starve it.
  app.use("/v1/*", (c, next) =>
    c.req.path === MIDTRANS_NOTIFICATION ? next() : defaultLimit(c, next),
  );

  app.get("/v1/me", async (c) => {
    const principal = c.get("principal");
    if (!principal) throw new AppError("UNAUTHENTICATED");
    const [user, registration] = await Promise.allSettled([
      callUpstream(c, "identity", "/v1/users/me", { method: "GET" }),
      principal.roles.includes("MEMBER")
        ? callUpstream(c, "member", "/v1/me/registration", { method: "GET" })
        : Promise.resolve(undefined),
    ]);
    const section = async (r: PromiseSettledResult<Response | undefined>) => {
      if (r.status === "rejected")
        return { error: { code: "UPSTREAM_UNAVAILABLE" } };
      if (!r.value) return null;
      const body = (await r.value.json()) as { code?: string };
      return r.value.ok
        ? { data: body }
        : {
            error: {
              code: body.code ?? "UPSTREAM_ERROR",
              status: r.value.status,
            },
          };
    };
    const userSection = await section(user);
    if (
      userSection &&
      "error" in userSection &&
      userSection.error?.code === "UNAUTHENTICATED"
    ) {
      throw new AppError("UNAUTHENTICATED");
    }
    return c.json({
      user: userSection,
      registration: await section(registration),
    });
  });

  if (deps.docs) {
    app.get("/v1/openapi.json", async (c) => {
      const docs = await Promise.allSettled(
        (Object.keys(deps.upstreams) as UpstreamName[]).map(async (name) => {
          const res = await doFetch(`${deps.upstreams[name]}/openapi.json`, {
            headers: (await deps.upstreamAuth?.(deps.upstreams[name])) ?? {},
          });
          return (await res.json()) as {
            paths?: Record<string, unknown>;
            components?: {
              schemas?: Record<string, unknown>;
              securitySchemes?: Record<string, unknown>;
            };
          };
        }),
      );
      const merged = {
        openapi: "3.1.0",
        info: { title: "LongevityHub API (gateway)", version: "0.1.0" },
        paths: {} as Record<string, unknown>,
        components: {
          schemas: {} as Record<string, unknown>,
          securitySchemes: {} as Record<string, unknown>,
        },
      };
      for (const d of docs) {
        if (d.status !== "fulfilled") continue;
        for (const [p, v] of Object.entries(d.value.paths ?? {}))
          if (p.startsWith("/v1/")) merged.paths[p] = v;
        Object.assign(
          merged.components.schemas,
          d.value.components?.schemas ?? {},
        );
        Object.assign(
          merged.components.securitySchemes,
          d.value.components?.securitySchemes ?? {},
        );
      }
      return c.json(merged);
    });
    app.get(
      "/v1/docs",
      Scalar({ url: "/v1/openapi.json", pageTitle: "LongevityHub API" }),
    );
  }

  app.all("/v1/*", async (c) => {
    const route = matchRoute(c.req.path);
    if (!route)
      return problemResponse(new AppError("NOT_FOUND"), c.get("requestId"));
    const url = new URL(c.req.url);
    const body = ["GET", "HEAD"].includes(c.req.method)
      ? undefined
      : await c.req.arrayBuffer();
    const res = await callUpstream(c, route.upstream, c.req.path, {
      method: c.req.method,
      body,
      search: url.search,
    });
    return relay(res);
  });

  return app;
};
