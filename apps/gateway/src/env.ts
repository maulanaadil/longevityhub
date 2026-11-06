import { BaseEnv, loadEnv } from "@repo/service-kit";
import { z } from "zod";

export const GatewayEnv = BaseEnv.extend({
  PORT: z.coerce.number().int().default(8080),
  IDENTITY_URL: z.string().url().default("http://localhost:8081"),
  MEMBER_URL: z.string().url().default("http://localhost:8082"),
  NOTIFICATION_URL: z.string().url().default("http://localhost:8083"),
  /** Requests per window (in-memory, per instance; Cloud Armor later). */
  RATE_LIMIT_SIGN_UP_PER_HOUR: z.coerce.number().int().default(10),
  RATE_LIMIT_SIGN_IN_PER_MINUTE: z.coerce.number().int().default(20),
  RATE_LIMIT_DEFAULT_PER_MINUTE: z.coerce.number().int().default(300),
});
export type GatewayEnv = z.infer<typeof GatewayEnv>;

export const loadGatewayEnv = () => loadEnv(GatewayEnv);
