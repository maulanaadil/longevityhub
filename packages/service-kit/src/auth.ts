import { AccessTokenClaims, type Role, isStaffRole } from "@repo/contracts";
import type { Context, MiddlewareHandler } from "hono";
import {
  createLocalJWKSet,
  createRemoteJWKSet,
  jwtVerify,
  type JSONWebKeySet,
  type JWTVerifyGetKey,
} from "jose";
import type { AppEnv, Principal } from "./context";
import { AppError } from "./errors";

export interface JwtVerifierOptions {
  issuer: string;
  audience: string;
  /** Remote JWKS (identity-service `/.well-known/jwks.json`). */
  jwksUrl?: string;
  /** Local key set (tests, identity-service itself). */
  jwks?: JSONWebKeySet | (() => Promise<JSONWebKeySet>);
}

export type JwtVerifier = (token: string) => Promise<Principal>;

export const createJwtVerifier = (opts: JwtVerifierOptions): JwtVerifier => {
  let getKey: JWTVerifyGetKey;
  if (opts.jwksUrl) {
    getKey = createRemoteJWKSet(new URL(opts.jwksUrl), {
      cacheMaxAge: 10 * 60 * 1000,
    });
  } else if (typeof opts.jwks === "function") {
    const load = opts.jwks;
    getKey = async (header, token) =>
      createLocalJWKSet(await load())(header, token);
  } else if (opts.jwks) {
    getKey = createLocalJWKSet(opts.jwks);
  } else {
    throw new Error("createJwtVerifier needs jwksUrl or jwks");
  }

  return async (token) => {
    let payload: unknown;
    try {
      ({ payload } = await jwtVerify(token, getKey, {
        issuer: opts.issuer,
        audience: opts.audience,
        algorithms: ["EdDSA"],
      }));
    } catch {
      throw new AppError("UNAUTHENTICATED", {
        detail: "Token tidak valid atau kedaluwarsa",
      });
    }
    const claims = AccessTokenClaims.safeParse(payload);
    if (!claims.success)
      throw new AppError("UNAUTHENTICATED", {
        detail: "Klaim token tidak valid",
      });
    const c = claims.data;
    return {
      userId: c.sub,
      roles: c.roles,
      hubIds: c.hubIds,
      memberId: c.memberId,
      mfa: c.mfa,
      tokenVersion: c.tv,
      token,
    };
  };
};

const bearer = (c: Context) => {
  const header =
    c.req.header("x-user-authorization") ?? c.req.header("authorization");
  if (!header?.startsWith("Bearer ")) return undefined;
  return header.slice("Bearer ".length).trim();
};

export const isStaff = (p: Principal) => p.roles.some(isStaffRole);

/**
 * Verifies the bearer token and stores the principal.
 * Staff tokens without MFA are rejected unless `allowMfaPending` is set (MFA enrollment routes).
 */
export const authenticate =
  (
    verify: JwtVerifier,
    opts: { optional?: boolean; allowMfaPending?: boolean } = {},
  ): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const token = bearer(c);
    if (!token) {
      if (opts.optional) return next();
      throw new AppError("UNAUTHENTICATED");
    }
    const principal = await verify(token);
    if (isStaff(principal) && !principal.mfa && !opts.allowMfaPending) {
      throw new AppError("MFA_ENROLLMENT_REQUIRED");
    }
    c.set("principal", principal);
    c.get("logger").setBindings?.({ userId: principal.userId });
    await next();
  };

export const getPrincipal = (c: Context<AppEnv>): Principal => {
  const p = c.get("principal");
  if (!p) throw new AppError("UNAUTHENTICATED");
  return p;
};

export const hasAnyRole = (p: Principal, roles: readonly Role[]) =>
  p.roles.some((r) => roles.includes(r));

export const requireRoles =
  (...roles: Role[]): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const p = getPrincipal(c);
    if (!hasAnyRole(p, roles)) throw new AppError("FORBIDDEN");
    await next();
  };

/** SUPER_ADMIN_IT has technical scope over all hubs; others only their assigned hubs. */
export const canAccessHub = (p: Principal, hubId: string | null | undefined) =>
  !!hubId && (p.roles.includes("SUPER_ADMIN_IT") || p.hubIds.includes(hubId));

export const assertHubAccess = (
  p: Principal,
  hubId: string | null | undefined,
) => {
  if (!canAccessHub(p, hubId)) throw new AppError("FORBIDDEN");
};

/** Hub ids a staff user may see, or `undefined` for all hubs. */
export const hubScope = (p: Principal): string[] | undefined =>
  p.roles.includes("SUPER_ADMIN_IT") ? undefined : p.hubIds;
