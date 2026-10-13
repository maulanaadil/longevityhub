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
  BUSINESS_CLOSING_HOUR: z.coerce.number().int().min(0).max(23).default(17),
  /** National holidays `YYYY-MM-DD`, comma-separated (P1-D09). */
  HOLIDAYS: z.string().optional(),
});
export type MemberEnv = z.infer<typeof MemberEnv>;

export const loadMemberEnv = (
  source: Record<string, string | undefined> = process.env,
) => loadEnv(MemberEnv, source);
