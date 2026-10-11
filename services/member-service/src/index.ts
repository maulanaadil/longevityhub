import {
  createDb,
  createFieldCipher,
  createInternalClient,
  createLogger,
  createLookupHasher,
  parseHolidays,
  runMigrations,
  startServer,
} from "@repo/service-kit";
import { transportFromEnv } from "@repo/events";
import { gcsDriver } from "@repo/storage";
import { fileURLToPath } from "node:url";
import { buildApp, createVerifier } from "./app";
import { SERVICE } from "./services/data";
import { backfillHubs } from "./services/admin";
import { loadMemberEnv } from "./env";

const env = loadMemberEnv();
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

const deps = {
  db,
  logger,
  cipher: createFieldCipher(env.PII_ENCRYPTION_KEY),
  hmac: createLookupHasher(env.PII_HMAC_KEY),
  storage: gcsDriver({
    bucket: env.STORAGE_BUCKET,
    emulatorEndpoint: env.STORAGE_EMULATOR_HOST,
    publicEmulatorEndpoint: env.STORAGE_PUBLIC_EMULATOR_HOST,
  }),
  calendar: {
    holidays: parseHolidays(env.HOLIDAYS),
    closingHour: env.BUSINESS_CLOSING_HOUR,
  },
  reviewSlaDays: env.REVIEW_SLA_BUSINESS_DAYS,
  identity: {
    client: createInternalClient({
      mode: env.INTERNAL_AUTH_MODE,
      caller: SERVICE,
    }),
    baseUrl: env.IDENTITY_URL,
  },
  transport: transportFromEnv(env, logger),
  verifier: createVerifier({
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
  draftArchiveDays: env.DRAFT_ARCHIVE_DAYS,
};

const { app, publisher } = buildApp(deps);
publisher.start();
void publisher
  .publishPending()
  .catch((err) => logger.error({ err }, "initial outbox publish failed"));
backfillHubs(deps)
  .then((n) => logger.info({ hubs: n }, "hub projection backfilled"))
  .catch((err) =>
    logger.warn({ err }, "hub backfill failed; will rely on hub events"),
  );

startServer({ app, port: env.PORT, logger, onShutdown: close });
