import { BaseEnv, loadEnv } from "@repo/service-kit";
import { z } from "zod";

export const NotificationEnv = BaseEnv.extend({
  SERVICE_NAME: z
    .literal("notification-service")
    .default("notification-service"),
  PORT: z.coerce.number().int().default(8083),
  DATABASE_URL: z.string().min(1),
  /** identity-service base URL, for the JWKS that verifies user tokens. */
  IDENTITY_URL: z.string().url().default("http://localhost:8081"),
  /** `expo` sends through the Expo push service; `log` only logs (tests, offline work). */
  PUSH_TRANSPORT: z.enum(["expo", "log"]).default("expo"),
  /** Optional Expo access token when "enhanced push security" is on for the EAS project. */
  EXPO_ACCESS_TOKEN: z.string().optional(),
});
export type NotificationEnv = z.infer<typeof NotificationEnv>;

export const loadNotificationEnv = (
  source: Record<string, string | undefined> = process.env,
) => loadEnv(NotificationEnv, source);
