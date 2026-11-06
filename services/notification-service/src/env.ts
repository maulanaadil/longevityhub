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
  /** Required in production with "enhanced push security" on, so a leaked device token cannot send pushes. */
  EXPO_ACCESS_TOKEN: z.string().optional(),
});
export type NotificationEnv = z.infer<typeof NotificationEnv>;

export const loadNotificationEnv = (
  source: Record<string, string | undefined> = process.env,
) => {
  const env = loadEnv(NotificationEnv, source);
  if (
    env.NODE_ENV === "production" &&
    (env.PUSH_TRANSPORT !== "expo" || !env.EXPO_ACCESS_TOKEN)
  )
    throw new Error(
      "PUSH_TRANSPORT=expo and EXPO_ACCESS_TOKEN are required in production",
    );
  return env;
};
