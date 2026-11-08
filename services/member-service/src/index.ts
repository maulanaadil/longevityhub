import {
  createDb,
  createInternalClient,
  createLogger,
  parseHolidays,
  runMigrations,
  startServer,
} from "@repo/service-kit";
import { transportFromEnv } from "@repo/events";
import { gcsDriver } from "@repo/storage";
import { fileURLToPath } from "node:url";
import { buildApp, createVerifier } from "./app";
import { midtransGateway } from "./modules/invoices/midtrans";
import { SERVICE } from "./shared/data";
import { syncHubs } from "./shared/hubs";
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
  calendar: {
    holidays: parseHolidays(env.HOLIDAYS),
    closingHour: env.BUSINESS_CLOSING_HOUR,
    openingHour: env.BUSINESS_OPENING_HOUR,
  },
  screeningSlaDays: env.SCREENING_SLA_BUSINESS_DAYS,
  paymentVerificationSlaDays: env.PAYMENT_VERIFICATION_SLA_BUSINESS_DAYS,
  baselineSlaDays: env.BASELINE_SLA_BUSINESS_DAYS,
  paymentInstructions: {
    bankName: env.PAYMENT_BANK_NAME,
    accountNumber: env.PAYMENT_ACCOUNT_NUMBER,
    accountHolder: env.PAYMENT_ACCOUNT_HOLDER,
    note: env.PAYMENT_NOTE,
  },
  storage: gcsDriver({
    bucket: env.STORAGE_BUCKET,
    emulatorEndpoint: env.STORAGE_EMULATOR_HOST,
    publicEmulatorEndpoint: env.STORAGE_PUBLIC_EMULATOR_HOST,
  }),
  identity: {
    client: createInternalClient({
      mode: env.INTERNAL_AUTH_MODE,
      caller: SERVICE,
    }),
    baseUrl: env.IDENTITY_URL,
  },
  midtrans: env.MIDTRANS_SERVER_KEY
    ? midtransGateway({
        serverKey: env.MIDTRANS_SERVER_KEY,
        production: env.MIDTRANS_IS_PRODUCTION,
        finishUrl: env.MIDTRANS_FINISH_URL,
        orderPrefix: env.MIDTRANS_ORDER_PREFIX,
        logger,
      })
    : null,
  transport: transportFromEnv(env, logger),
  internalAuth: {
    mode: env.INTERNAL_AUTH_MODE,
    audience: env.INTERNAL_AUDIENCE,
    allowedCallers: env.INTERNAL_ALLOWED_CALLERS.split(",").filter(Boolean),
  },
  verifier: createVerifier({
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    jwksUrl: `${env.IDENTITY_URL}/.well-known/jwks.json`,
  }),
  docs: env.ENABLE_DOCS ?? env.NODE_ENV !== "production",
};

const { app, publisher } = buildApp(deps);
publisher.start();
void publisher
  .publishPending()
  .catch((err) => logger.error({ err }, "initial outbox publish failed"));
syncHubs(deps)
  .then((n) => logger.info({ hubs: n }, "hubs synced from identity-service"))
  .catch((err) =>
    logger.warn({ err }, "hub sync failed; retried on the first unknown hub"),
  );

startServer({ app, port: env.PORT, logger, onShutdown: close });
