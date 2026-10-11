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
