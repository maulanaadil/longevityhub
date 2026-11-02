import {
  exportJWK,
  generateKeyPair,
  importJWK,
  SignJWT,
  type JSONWebKeySet,
  type JWK,
  type KeyObject,
} from "jose";
import type { AccessTokenClaims } from "@repo/contracts";
import type { Db } from "@repo/service-kit";
import { signingKeys } from "../modules/auth/schema";

export interface SigningKeys {
  kid: string;
  privateKey: KeyObject | Uint8Array;
  jwks: JSONWebKeySet;
}

const publicPart = (jwk: JWK): JWK => {
  const { d: _d, ...pub } = jwk;
  return { ...pub, alg: "EdDSA", use: "sig" };
};

/**
 * Production: `JWT_PRIVATE_JWK` from Secret Manager.
 * Development/test: generate once and persist in `signing_keys`.
 */
export const loadSigningKeys = async (opts: {
  db: Db;
  privateJwk?: string;
  previousPublicJwks?: string;
  production: boolean;
}): Promise<SigningKeys> => {
  let privateJwk: JWK;
  if (opts.privateJwk) {
    privateJwk = JSON.parse(opts.privateJwk) as JWK;
  } else {
    if (opts.production)
      throw new Error("JWT_PRIVATE_JWK is required in production");
    const [existing] = await opts.db.select().from(signingKeys).limit(1);
    if (existing) {
      privateJwk = existing.privateJwk as JWK;
    } else {
      const { privateKey } = await generateKeyPair("EdDSA", {
        crv: "Ed25519",
        extractable: true,
      });
      privateJwk = {
        ...(await exportJWK(privateKey)),
        kid: `dev-${Date.now()}`,
      };
      await opts.db
        .insert(signingKeys)
        .values({
          kid: privateJwk.kid!,
          privateJwk,
          publicJwk: publicPart(privateJwk),
        })
        .onConflictDoNothing();
    }
  }
  if (!privateJwk.kid) throw new Error("Signing JWK must have a kid");
  const previous = opts.previousPublicJwks
    ? (JSON.parse(opts.previousPublicJwks) as JSONWebKeySet).keys
    : [];
  return {
    kid: privateJwk.kid,
    privateKey: await importJWK(privateJwk, "EdDSA"),
    jwks: { keys: [publicPart(privateJwk), ...previous] },
  };
};

export const signAccessToken = async (
  keys: SigningKeys,
  claims: AccessTokenClaims,
  opts: { issuer: string; audience: string; ttlSec: number },
) => {
  const expiresAt = new Date(Date.now() + opts.ttlSec * 1000);
  const { sub, ...rest } = claims;
  const token = await new SignJWT(rest)
    .setProtectedHeader({ alg: "EdDSA", kid: keys.kid, typ: "JWT" })
    .setSubject(sub)
    .setIssuer(opts.issuer)
    .setAudience(opts.audience)
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(keys.privateKey);
  return { token, expiresAt };
};
