import { BaseEnv, loadEnv } from "@repo/service-kit";
import { z } from "zod";

export const MemberEnv = BaseEnv.extend({
  SERVICE_NAME: z.literal("member-service").default("member-service"),
  PORT: z.coerce.number().int().default(8082),
  DATABASE_URL: z.string().min(1),
  /** identity-service base URL (JWKS + internal API). */
  IDENTITY_URL: z.string().url().default("http://localhost:8081"),
  /** base64 32-byte keys for identity-number encryption and lookup hash. */
  PII_ENCRYPTION_KEY: z.string().min(40),
  PII_HMAC_KEY: z.string().min(40),
  EVENT_TRANSPORT: z.enum(["pubsub", "http", "log"]).default("log"),
  GCP_PROJECT_ID: z.string().optional(),
  EVENT_HTTP_SUBSCRIBERS: z.string().optional(),
  STORAGE_BUCKET: z.string().default("lh-dev-documents"),
  /** fake-gcs-server endpoint for local development. */
  STORAGE_EMULATOR_HOST: z.string().optional(),
  STORAGE_PUBLIC_EMULATOR_HOST: z.string().optional(),
  /** Review SLA in business days (SRS: review kelayakan ≤ 2 hari kerja). */
  REVIEW_SLA_BUSINESS_DAYS: z.coerce.number().int().default(2),
  BUSINESS_CLOSING_HOUR: z.coerce.number().int().min(0).max(23).default(17),
  /** National holidays `YYYY-MM-DD`, comma-separated (P1-D09). */
  HOLIDAYS: z.string().optional(),
  DRAFT_ARCHIVE_DAYS: z.coerce.number().int().default(30),
});
export type MemberEnv = z.infer<typeof MemberEnv>;

export const loadMemberEnv = (
  source: Record<string, string | undefined> = process.env,
) => loadEnv(MemberEnv, source);
