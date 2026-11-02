import {
  createDb,
  createFieldCipher,
  createLogger,
  runMigrations,
  startServer,
} from "@repo/service-kit";
import { transportFromEnv } from "@repo/events";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app";
import { SERVICE } from "./shared/http";
import { loadSigningKeys } from "./domain/keys";
import { loadIdentityEnv } from "./env";

const env = loadIdentityEnv();
const logger = createLogger({
  service: SERVICE,
  level: env.LOG_LEVEL,
  pretty: env.LOG_PRETTY,
});
const { db, close } = createDb(env.DATABASE_URL);

if (env.NODE_ENV !== "production") {
  await runMigrations(
    db,
    fileURLToPath(new URL("../drizzle", import.meta.url)),
  );
}

const keys = await loadSigningKeys({
  db,
  privateJwk: env.JWT_PRIVATE_JWK,
  previousPublicJwks: env.JWT_PREVIOUS_PUBLIC_JWKS,
  production: env.NODE_ENV === "production",
});

const { app, publisher } = buildApp({
  db,
  logger,
  keys,
  mfaCipher: createFieldCipher(env.MFA_ENCRYPTION_KEY),
  transport: transportFromEnv(env, logger),
  issuer: env.JWT_ISSUER,
  audience: env.JWT_AUDIENCE,
  accessTtlSec: env.ACCESS_TOKEN_TTL_SEC,
  refreshTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
  internalAuth: {
    mode: env.INTERNAL_AUTH_MODE,
    audience: env.INTERNAL_AUDIENCE,
    allowedCallers: env.INTERNAL_ALLOWED_CALLERS.split(",").filter(Boolean),
  },
  docs: env.ENABLE_DOCS ?? env.NODE_ENV !== "production",
});

publisher.start();
void publisher
  .publishPending()
  .catch((err) => logger.error({ err }, "initial outbox publish failed"));

startServer({ app, port: env.PORT, logger, onShutdown: close });
