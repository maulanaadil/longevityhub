import pino, { type Logger } from "pino";

export type { Logger };

/** Fields that must never reach logs in clear text (NF-04). */
const REDACT_PATHS = [
  "password",
  "newPassword",
  "*.password",
  "*.newPassword",
  "token",
  "*.token",
  "refreshToken",
  "*.refreshToken",
  "accessToken",
  "*.accessToken",
  "totpCode",
  "*.totpCode",
  "phone",
  "*.phone",
  "email",
  "*.email",
  "identityNumber",
  "*.identityNumber",
  "req.headers.authorization",
  'req.headers["x-user-authorization"]',
  "headers.authorization",
];

/** Error fields where drivers echo query values (drizzle `params`, Postgres `detail` "Key (nik)=(…)"). */
const VALUE_FIELDS = ["params", "parameters", "detail", "where"];
/** A free-text param can span lines, so cut to the stack frames (or the end), not just one line. */
const PARAMS = /\nparams: [\s\S]*?(?=\n {4}at |\ncaused by:|$)/g;

type SerializedError = Record<string, unknown>;

const withoutQueryValues = (err: unknown, depth = 0): unknown => {
  if (!err || typeof err !== "object" || depth > 5) return err;
  const out: SerializedError = { ...err };
  for (const field of VALUE_FIELDS) delete out[field];
  for (const field of ["message", "stack"])
    if (typeof out[field] === "string")
      out[field] = out[field].replace(PARAMS, "\nparams: [REDACTED]");
  if (out.cause) out.cause = withoutQueryValues(out.cause, depth + 1);
  return out;
};

const causeSummary = (cause: unknown) =>
  cause && typeof cause === "object"
    ? {
        name: "name" in cause ? cause.name : undefined,
        code: "code" in cause ? cause.code : undefined,
        message: "message" in cause ? cause.message : undefined,
      }
    : undefined;

/** Query values can carry NIK, phone numbers or push tokens, so they never reach logs (NF-04). */
export const serializeError = (err: unknown) =>
  withoutQueryValues(
    err instanceof Error
      ? { ...pino.stdSerializers.err(err), cause: causeSummary(err.cause) }
      : err,
  );

const LEVEL_TO_SEVERITY: Record<string, string> = {
  trace: "DEBUG",
  debug: "DEBUG",
  info: "INFO",
  warn: "WARNING",
  error: "ERROR",
  fatal: "CRITICAL",
};

export const createLogger = (opts: {
  service: string;
  level?: string;
  pretty?: boolean;
}): Logger =>
  pino({
    level: opts.level ?? "info",
    base: { service: opts.service },
    messageKey: "message",
    redact: { paths: REDACT_PATHS, censor: "[REDACTED]" },
    serializers: { err: serializeError },
    formatters: {
      // Cloud Logging reads `severity`.
      level: (label) => ({
        severity: LEVEL_TO_SEVERITY[label] ?? "DEFAULT",
        level: label,
      }),
    },
    ...(opts.pretty
      ? {
          transport: {
            target: "pino-pretty",
            options: { messageKey: "message", colorize: true },
          },
        }
      : {}),
  });
