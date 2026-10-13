import { BaseEnv, loadEnv } from "@repo/service-kit";
import { z } from "zod";

export const IdentityEnv = BaseEnv.extend({
  SERVICE_NAME: z.literal("identity-service").default("identity-service"),
  PORT: z.coerce.number().int().default(8081),
  DATABASE_URL: z.string().min(1),
  /** Ed25519 private JWK (JSON, with `kid`). Required in production; generated and stored in dev. */
  JWT_PRIVATE_JWK: z.string().optional(),
  /** Extra public JWKS (JSON) kept during key rotation. */
  JWT_PREVIOUS_PUBLIC_JWKS: z.string().optional(),
  ACCESS_TOKEN_TTL_SEC: z.coerce
    .number()
    .int()
    .default(15 * 60),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().default(30),
  /** base64 32-byte key for TOTP secret encryption. */
  MFA_ENCRYPTION_KEY: z.string().min(40),
  EVENT_TRANSPORT: z.enum(["pubsub", "http", "log"]).default("log"),
  GCP_PROJECT_ID: z.string().optional(),
  EVENT_HTTP_SUBSCRIBERS: z.string().optional(),
  SEED_DEV_PASSWORD: z.string().default("Rahasia-Dev-123"),
});
export type IdentityEnv = z.infer<typeof IdentityEnv>;

export const loadIdentityEnv = (
  source: Record<string, string | undefined> = process.env,
) => loadEnv(IdentityEnv, source);
