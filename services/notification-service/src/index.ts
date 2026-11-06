import {
  createDb,
  createJwtVerifier,
  createLogger,
  runMigrations,
  startServer,
} from "@repo/service-kit";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app";
import { expoPush, logPush } from "./modules/notifications/push";
import { SERVICE } from "./shared/http";
import { loadNotificationEnv } from "./env";

const env = loadNotificationEnv();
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

const app = buildApp({
  db,
  logger,
  push:
    env.PUSH_TRANSPORT === "expo"
      ? expoPush({ accessToken: env.EXPO_ACCESS_TOKEN, logger })
      : logPush(logger),
  verifier: createJwtVerifier({
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    jwksUrl: `${env.IDENTITY_URL}/.well-known/jwks.json`,
  }),
  internalAuth: {
    mode: env.INTERNAL_AUTH_MODE,
    audience: env.INTERNAL_AUDIENCE,
    allowedCallers: env.INTERNAL_ALLOWED_CALLERS.split(",").filter(Boolean),
  },
  docs: env.ENABLE_DOCS ?? env.NODE_ENV !== "production",
});

startServer({ app, port: env.PORT, logger, onShutdown: close });
