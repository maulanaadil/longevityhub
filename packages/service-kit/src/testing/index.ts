import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import type { AccessTokenClaims, Role } from "@repo/contracts";
import { exportJWK, generateKeyPair, SignJWT, type JSONWebKeySet } from "jose";
import { randomUUID } from "node:crypto";

export const TEST_ISSUER = "https://identity.longevityhub.internal";
export const TEST_AUDIENCE = "longevityhub-api";

/** Ed25519 key pair + helper to mint access tokens shaped like identity-service tokens. */
export const createTestKeys = async () => {
  const { publicKey, privateKey } = await generateKeyPair("EdDSA", {
    crv: "Ed25519",
    extractable: true,
  });
  const jwk = {
    ...(await exportJWK(publicKey)),
    kid: "test-key",
    alg: "EdDSA",
    use: "sig",
  };
  const jwks: JSONWebKeySet = { keys: [jwk] };

  const sign = async (
    claims: Partial<AccessTokenClaims> & { roles: Role[] },
  ) => {
    const {
      sub = randomUUID(),
      hubIds = [],
      memberId = null,
      mfa = true,
      tv = 1,
      roles,
    } = claims;
    return new SignJWT({ roles, hubIds, memberId, mfa, tv })
      .setProtectedHeader({ alg: "EdDSA", kid: "test-key" })
      .setSubject(sub)
      .setIssuer(TEST_ISSUER)
      .setAudience(TEST_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(privateKey);
  };

  return { jwks, sign };
};

/** Starts a throwaway Postgres 16 container (Docker required). */
export const startPostgres = async (): Promise<{
  url: string;
  container: StartedPostgreSqlContainer;
}> => {
  const container = await new PostgreSqlContainer("postgres:16-alpine").start();
  return { url: container.getConnectionUri(), container };
};

/** Builds JSON request init for `app.request()`. */
export const jsonRequest = (
  method: string,
  body?: unknown,
  opts: {
    token?: string;
    idempotencyKey?: string;
    ifMatch?: number;
    headers?: Record<string, string>;
  } = {},
): RequestInit => ({
  method,
  headers: {
    "content-type": "application/json",
    ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    ...(opts.idempotencyKey ? { "idempotency-key": opts.idempotencyKey } : {}),
    ...(opts.ifMatch !== undefined ? { "if-match": `"${opts.ifMatch}"` } : {}),
    ...opts.headers,
  },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
