import type { MiddlewareHandler } from "hono";
import { GoogleAuth, OAuth2Client } from "google-auth-library";
import type { AppEnv } from "./context";
import { AppError } from "./errors";

export interface InternalAuthOptions {
  mode: "google" | "dev";
  /** google mode: expected `aud` of the ID token (this service's URL). */
  audience?: string;
  /** google mode: service-account emails allowed to call. */
  allowedCallers: string[];
}

const oauthClient = new OAuth2Client();

/**
 * Protects `/internal/*` routes.
 * - google: Cloud Run / Pub/Sub / Scheduler send a Google-signed OIDC ID token.
 * - dev: `x-internal-caller: <service>` header (never allowed in production, see loadEnv).
 */
export const requireInternal = (
  opts: InternalAuthOptions,
): MiddlewareHandler<AppEnv> => {
  // Without an audience, an ID token minted for another service would be accepted here.
  if (opts.mode === "google" && !opts.audience)
    throw new Error(
      "INTERNAL_AUDIENCE is required when INTERNAL_AUTH_MODE=google",
    );
  return async (c, next) => {
    if (opts.mode === "dev") {
      const caller = c.req.header("x-internal-caller");
      if (!caller)
        throw new AppError("UNAUTHENTICATED", {
          detail: "Missing internal caller",
        });
      c.set("internalCaller", caller);
      return next();
    }
    const header = c.req.header("authorization");
    if (!header?.startsWith("Bearer ")) throw new AppError("UNAUTHENTICATED");
    try {
      const ticket = await oauthClient.verifyIdToken({
        idToken: header.slice(7),
        audience: opts.audience,
      });
      const email = ticket.getPayload()?.email;
      if (!email || !opts.allowedCallers.includes(email))
        throw new Error("caller not allowed");
      c.set("internalCaller", email);
    } catch {
      throw new AppError("FORBIDDEN", {
        detail: "Internal caller not allowed",
      });
    }
    await next();
  };
};

export interface InternalClientOptions {
  mode: "google" | "dev";
  /** Name sent as `x-internal-caller` in dev mode. */
  caller: string;
  timeoutMs?: number;
}

const googleAuth = new GoogleAuth();

/**
 * Service-to-service HTTP client. Attaches a Google ID token (audience = target origin)
 * in google mode, or the dev caller header otherwise. Throws AppError on non-2xx.
 */
export const createInternalClient = (opts: InternalClientOptions) => {
  const authHeaders = async (url: string): Promise<Record<string, string>> => {
    if (opts.mode === "dev") return { "x-internal-caller": opts.caller };
    const audience = new URL(url).origin;
    const client = await googleAuth.getIdTokenClient(audience);
    const headers = await client.getRequestHeaders(url);
    const auth = headers.get("authorization");
    return auth ? { authorization: auth } : {};
  };

  return async <T = unknown>(
    url: string,
    init: {
      method?: string;
      body?: unknown;
      requestId?: string;
      userToken?: string;
    } = {},
  ): Promise<T> => {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      ...(await authHeaders(url)),
    };
    if (init.requestId) headers["x-request-id"] = init.requestId;
    if (init.userToken)
      headers["x-user-authorization"] = `Bearer ${init.userToken}`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: init.method ?? (init.body === undefined ? "GET" : "POST"),
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 3000),
      });
    } catch (err) {
      throw new AppError("UPSTREAM_UNAVAILABLE", {
        detail: `Internal call failed: ${(err as Error).message}`,
      });
    }
    const text = await res.text();
    const json = text ? (JSON.parse(text) as unknown) : undefined;
    if (!res.ok) {
      const code = (json as { code?: string } | undefined)?.code;
      throw new AppError(
        res.status >= 500 ? "UPSTREAM_UNAVAILABLE" : "CONFLICT",
        {
          detail: `Internal call ${url} failed with ${res.status}${code ? ` (${code})` : ""}`,
        },
      );
    }
    return json as T;
  };
};

export type InternalClient = ReturnType<typeof createInternalClient>;
