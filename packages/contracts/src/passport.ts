import { z } from "zod";
import { LocalDate } from "./common";
import { BaselineDataStatus, BaselineDomain } from "./enums";
import { CoachRef } from "./membership";

export const BASELINE_DOMAIN_LABEL: Record<BaselineDomain, string> = {
  INDEKS_TUBUH: "Indeks tubuh",
  AKTIVITAS_HARIAN: "Aktivitas harian",
  EXERCISE_KEMAMPUAN_FISIK: "Exercise & kemampuan fisik",
  TIDUR: "Tidur",
  POLA_MAKAN: "Pola makan",
  NUTRISI_KHUSUS: "Nutrisi khusus",
  STATUS_PSIKOLOGIS: "Status psikologis",
  SOCIAL_ENGAGEMENT: "Social engagement",
};

export const BASELINE_DATA_STATUS_LABEL: Record<BaselineDataStatus, string> = {
  TERSEDIA: "Tersedia",
  BELUM_DIUKUR: "Belum diukur",
  TIDAK_BERLAKU: "Tidak berlaku (N/A)",
};

const changeReason = z
  .string()
  .trim()
  .min(5)
  .max(500)
  .optional()
  .describe("Required when the domain already has a version");

export const RecordBaselineRequest = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("TERSEDIA"),
    finding: z.string().trim().min(1).max(2000),
    measuredOn: LocalDate,
    source: z.string().trim().min(1).max(200),
    changeReason,
  }),
  z.object({
    status: z.enum(["BELUM_DIUKUR", "TIDAK_BERLAKU"]),
    reason: z.string().trim().min(5).max(500),
    changeReason,
  }),
]);
export type RecordBaselineRequest = z.infer<typeof RecordBaselineRequest>;

export const BaselineEntryView = z.object({
  domain: BaselineDomain,
  version: z.number().int(),
  status: BaselineDataStatus,
  finding: z.string().nullable(),
  measuredOn: LocalDate.nullable(),
  source: z.string().nullable(),
  reason: z.string().nullable(),
  changeReason: z.string().nullable(),
  recordedBy: CoachRef,
  recordedAt: z.string(),
  validatedBy: CoachRef.nullable(),
  validatedAt: z.string().nullable(),
});
export type BaselineEntryView = z.infer<typeof BaselineEntryView>;

export const BaselineView = z.object({
  profileId: z.uuid(),
  fullName: z.string(),
  passportId: z.uuid(),
  passportNumber: z.string(),
  coach: CoachRef.nullable().describe("The Health Coach who validates"),
  domains: z.array(
    z.object({ domain: BaselineDomain, current: BaselineEntryView.nullable() }),
  ),
  complete: z
    .boolean()
    .describe("Every domain recorded and validated by the Health Coach"),
});
export type BaselineView = z.infer<typeof BaselineView>;
