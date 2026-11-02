import { z } from "zod";
import { LocalDate } from "./common";
import {
  BillingPeriod,
  CommunicationPreference,
  HealthStatus,
  MembershipStatus,
  ScreeningDirective,
  Sex,
} from "./enums";

/** Offered as choices; the member may still write another relationship under Lainnya. */
export const EMERGENCY_RELATIONSHIPS = [
  "Suami",
  "Istri",
  "Orang tua",
  "Anak",
  "Saudara kandung",
  "Kerabat",
  "Teman",
] as const;

/** Data diri & kontak printed on the Paspor Sehat (page "Data Diri & Kontak"); filled by the member. */
export const PassportDataRequest = z.object({
  address: z.string().trim().min(5).max(500),
  communicationPreference: CommunicationPreference,
  emergencyContactName: z.string().trim().min(2).max(150),
  emergencyContactRelationship: z.string().trim().min(2).max(60),
  emergencyContactPhone: z.string().trim().min(8).max(20),
});
export type PassportDataRequest = z.infer<typeof PassportDataRequest>;

export const CoachRef = z.object({ userId: z.uuid(), name: z.string() });

export const MembershipView = z.object({
  membershipId: z.uuid(),
  status: MembershipStatus,
  packageName: z.string(),
  period: BillingPeriod,
  startDate: LocalDate,
  endDate: LocalDate,
  coach: CoachRef.nullable(),
  passportId: z.uuid(),
  passportNumber: z.string(),
  issuedAt: z.string(),
  onboardingCompletedAt: z
    .string()
    .nullable()
    .describe(
      "When the member confirmed the onboarding guide (SOP langkah 12)",
    ),
});
export type MembershipView = z.infer<typeof MembershipView>;

export const CoachView = z.object({
  userId: z.uuid(),
  name: z.string(),
  email: z.string().nullable(),
});
export type CoachView = z.infer<typeof CoachView>;
export const CoachListResponse = z.object({ items: z.array(CoachView) });
export type CoachListResponse = z.infer<typeof CoachListResponse>;

export const AssignCoachRequest = z.object({ coachUserId: z.uuid() });

/** Everything the printable Paspor Sehat needs; the doctor's notes are left for handwriting. */
export const PassportPrintView = z.object({
  passportId: z.uuid(),
  passportNumber: z.string(),
  issuedAt: z.string(),
  memberNumber: z.string(),
  fullName: z.string(),
  birthDate: LocalDate,
  sex: Sex,
  phone: z.string().nullable(),
  address: z.string().nullable(),
  communicationPreference: CommunicationPreference.nullable(),
  emergencyContact: z
    .object({ name: z.string(), relationship: z.string(), phone: z.string() })
    .nullable(),
  hubName: z.string().nullable(),
  packageName: z.string(),
  startDate: LocalDate,
  endDate: LocalDate,
  coachName: z.string().nullable(),
  healthStatus: HealthStatus.nullable(),
  directive: ScreeningDirective.nullable(),
  screenedAt: z.string().nullable(),
});
export type PassportPrintView = z.infer<typeof PassportPrintView>;
