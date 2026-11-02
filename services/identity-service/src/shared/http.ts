import type { EventTransport } from "@repo/events";
import {
  actionContext,
  authenticate,
  createJwtVerifier,
  idempotency,
  requireInternal,
  type Db,
  type FieldCipher,
  type Logger,
} from "@repo/service-kit";
import type { SigningKeys } from "../domain/keys";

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

export const createGuards = (deps: IdentityAppDeps) => {
  const verify = createJwtVerifier({
    issuer: deps.issuer,
    audience: deps.audience,
    jwks: deps.keys.jwks,
  });
  return {
    auth: authenticate(verify),
    authMfaPending: authenticate(verify, { allowMfaPending: true }),
    optionalAuth: authenticate(verify, {
      optional: true,
      allowMfaPending: true,
    }),
    internalAuth: requireInternal(deps.internalAuth),
    idem: idempotency(deps.db),
  };
};

export type Guards = ReturnType<typeof createGuards>;

export const ctx = (c: Parameters<typeof actionContext>[0]) =>
  actionContext(c, SERVICE);

export const userAgent = (c: {
  req: { header: (n: string) => string | undefined };
}) => c.req.header("user-agent");
