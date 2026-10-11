import { z } from "zod";

const booleanish = z
  .enum(["true", "false", "1", "0"])
  .transform((v) => v === "true" || v === "1");

/** Environment variables shared by every service. */
export const BaseEnv = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().default(8080),
  LOG_LEVEL: z
    .enum(["trace", "debug", "info", "warn", "error", "fatal"])
    .default("info"),
  LOG_PRETTY: booleanish.default(false),
  /** `google`: verify Google-signed ID tokens. `dev`: trust `x-internal-caller` (refused in production). */
  INTERNAL_AUTH_MODE: z.enum(["google", "dev"]).default("dev"),
  /** Comma-separated service-account emails allowed to call /internal/* in `google` mode. */
  INTERNAL_ALLOWED_CALLERS: z.string().default(""),
  /** Audience expected in internal ID tokens (this service's URL). */
  INTERNAL_AUDIENCE: z.string().optional(),
  JWT_ISSUER: z.string().default("https://identity.longevityhub.internal"),
  JWT_AUDIENCE: z.string().default("longevityhub-api"),
  ENABLE_DOCS: booleanish.optional(),
});
export type BaseEnv = z.infer<typeof BaseEnv>;

export const loadEnv = <T extends z.ZodObject>(
  schema: T,
  source: Record<string, string | undefined> = process.env,
): z.infer<T> => {
  const result = schema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map(
      (i) => `  - ${i.path.join(".")}: ${i.message}`,
    );
    throw new Error(`Invalid environment configuration:\n${issues.join("\n")}`);
  }
  const env = result.data as z.infer<T> & Partial<BaseEnv>;
  if (env.NODE_ENV === "production" && env.INTERNAL_AUTH_MODE === "dev") {
    throw new Error("INTERNAL_AUTH_MODE=dev is not allowed in production");
  }
  return env;
};
