import { BaseEnv, loadEnv } from "@repo/service-kit";
import { z } from "zod";

export const MemberEnv = BaseEnv.extend({
  SERVICE_NAME: z.literal("member-service").default("member-service"),
  PORT: z.coerce.number().int().default(8082),
  DATABASE_URL: z.string().min(1),
  /** identity-service base URL (JWKS + internal API). */
  IDENTITY_URL: z.string().url().default("http://localhost:8081"),
  /** First screening SLA in business days (prosedur langkah 5: ≤ 2 hari kerja). */
  SCREENING_SLA_BUSINESS_DAYS: z.coerce.number().int().default(2),
  /** Payment verification SLA in business days (SOP Registrasi langkah 9: ≤ 1 hari kerja). */
  PAYMENT_VERIFICATION_SLA_BUSINESS_DAYS: z.coerce.number().int().default(1),
  /** DRAF transfer account shown on invoices until Finance confirms the real one. */
  PAYMENT_BANK_NAME: z.string().default("Bank (DRAF)"),
  PAYMENT_ACCOUNT_NUMBER: z.string().default("0000000000"),
  PAYMENT_ACCOUNT_HOLDER: z.string().default("Longevity Hub (DRAF)"),
  PAYMENT_NOTE: z
    .string()
    .default(
      "Transfer sesuai total tagihan, lalu unggah bukti transfer di aplikasi.",
    ),
  /** Unset disables Midtrans; members then pay by transfer and upload a proof. */
  MIDTRANS_SERVER_KEY: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  MIDTRANS_IS_PRODUCTION: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  /** Where Snap sends the member after paying, e.g. the app's `longevityhub://` link. */
  MIDTRANS_ORDER_PREFIX: z
    .string()
    .regex(/^[A-Za-z0-9]{0,10}$/)
    .optional()
    .transform((v) => v || undefined),
  MIDTRANS_FINISH_URL: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  STORAGE_BUCKET: z.string().default("lh-dev-documents"),
  /** fake-gcs-server endpoint for local development. */
  STORAGE_EMULATOR_HOST: z.string().optional(),
  STORAGE_PUBLIC_EMULATOR_HOST: z.string().optional(),
  /** Baseline must be scheduled within N business days of activation (SOP Registrasi langkah 11: ≤ 3 hari kerja). */
  BASELINE_SLA_BUSINESS_DAYS: z.coerce.number().int().default(3),
  BUSINESS_CLOSING_HOUR: z.coerce.number().int().min(0).max(23).default(17),
  BUSINESS_OPENING_HOUR: z.coerce.number().int().min(0).max(23).default(8),
  /** Outbox delivery; defaults reach a local notification-service so an old `.env` keeps working. */
  EVENT_TRANSPORT: z.enum(["pubsub", "http", "log"]).default("http"),
  GCP_PROJECT_ID: z.string().optional(),
  EVENT_HTTP_SUBSCRIBERS: z
    .string()
    .default("http://localhost:8083/internal/events"),
  /** National holidays `YYYY-MM-DD`, comma-separated (P1-D09). */
  HOLIDAYS: z.string().optional(),
});
export type MemberEnv = z.infer<typeof MemberEnv>;

export const loadMemberEnv = (
  source: Record<string, string | undefined> = process.env,
) => {
  const env = loadEnv(MemberEnv, source);
  // The http and log defaults are for local work; in production they would silently stall notifications.
  if (env.NODE_ENV === "production" && env.EVENT_TRANSPORT !== "pubsub")
    throw new Error("EVENT_TRANSPORT must be pubsub in production");
  // Staging runs NODE_ENV=production on sandbox, and newer sandbox keys may lack `SB-`; only a clear mismatch fails.
  if (env.MIDTRANS_IS_PRODUCTION && env.MIDTRANS_SERVER_KEY?.startsWith("SB-"))
    throw new Error(
      "a Midtrans sandbox key cannot run with MIDTRANS_IS_PRODUCTION",
    );
  return env;
};
