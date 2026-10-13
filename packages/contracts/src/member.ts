import { z } from "zod";
import {
  DIRECTIVES_BY_STATUS,
  Eligibility,
  HealthStatus,
  RedFlag,
  RegistrationStatus,
  ScreeningDirective,
  CommunicationPreference,
  ScreeningStatus,
  Sex,
} from "./enums";
import { AgreementRecordView } from "./agreements";
import { LocalDate, paginated, PaginationQuery } from "./common";
import { InvoiceView } from "./invoices";
import { MembershipView } from "./membership";

export const RegisterProfileRequest = z.object({
  fullName: z.string().trim().min(2).max(150),
  birthDate: LocalDate,
  sex: Sex,
  hubId: z.uuid(),
});
export type RegisterProfileRequest = z.infer<typeof RegisterProfileRequest>;

/** Informasi kesehatan awal, filled by the member (SOP Registrasi langkah 4). */
export const HealthInfoRequest = z.object({
  complaintsGoals: z.string().trim().min(3).max(2000),
  medicalHistory: z.string().trim().max(2000),
  medicationsAllergies: z.string().trim().max(2000),
  activityLimitations: z.string().trim().max(2000),
  redFlags: z.array(RedFlag).max(RedFlag.options.length),
});
export type HealthInfoRequest = z.infer<typeof HealthInfoRequest>;

export const HealthInfoView = HealthInfoRequest.extend({
  submittedAt: z.string(),
});

export const ScreeningView = z.object({
  screeningId: z.uuid(),
  status: ScreeningStatus,
  dueAt: z.string(),
  overdue: z.boolean(),
  healthInfoSubmitted: z.boolean(),
  healthInfo: HealthInfoView.nullable(),
  examination: z.string().nullable(),
  clinicalAssessment: z.string().nullable(),
  healthStatus: HealthStatus.nullable(),
  directive: ScreeningDirective.nullable(),
  directiveNotes: z.string().nullable(),
  location: z.string().nullable(),
  eligibility: Eligibility.nullable(),
  doctorId: z.uuid().nullable(),
  decidedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type ScreeningView = z.infer<typeof ScreeningView>;

export const ProfileView = z.object({
  profileId: z.uuid(),
  userId: z.uuid(),
  status: RegistrationStatus,
  memberNumber: z.string().nullable(),
  hubId: z.uuid(),
  hubName: z.string().nullable(),
  fullName: z.string(),
  birthDate: z.string(),
  sex: Sex,
  phone: z.string().nullable(),
  createdAt: z.string(),
  verifiedAt: z.string().nullable(),
  rejectionReason: z.string().nullable(),
  screening: ScreeningView.nullable(),
  agreements: z.array(AgreementRecordView),
  agreementsComplete: z.boolean(),
  invoice: InvoiceView.nullable().describe(
    "Latest invoice that is not cancelled",
  ),
  address: z.string().nullable(),
  communicationPreference: CommunicationPreference.nullable(),
  emergencyContact: z
    .object({ name: z.string(), relationship: z.string(), phone: z.string() })
    .nullable(),
  passportDataComplete: z.boolean(),
  membership: MembershipView.nullable().describe("Latest membership period"),
});
export type ProfileView = z.infer<typeof ProfileView>;

export const RegistrationQueueQuery = PaginationQuery.extend({
  status: RegistrationStatus.optional().describe("Omit for every status"),
});

export const RegistrationQueueItem = z.object({
  profileId: z.uuid(),
  fullName: z.string(),
  hubId: z.uuid(),
  hubName: z.string().nullable(),
  status: RegistrationStatus,
  memberNumber: z.string().nullable(),
  createdAt: z.string(),
});
export type RegistrationQueueItem = z.infer<typeof RegistrationQueueItem>;
export const RegistrationQueueResponse = paginated(RegistrationQueueItem);

export const RejectRequest = z.object({
  reason: z.string().trim().min(5).max(500),
});

export const ScreeningQueueQuery = PaginationQuery.extend({
  status: ScreeningStatus.default("MENUNGGU_SKRINING"),
});

export const ScreeningQueueItem = z.object({
  screeningId: z.uuid(),
  profileId: z.uuid(),
  fullName: z.string(),
  memberNumber: z.string().nullable(),
  hubId: z.uuid(),
  hubName: z.string().nullable(),
  status: ScreeningStatus,
  dueAt: z.string(),
  overdue: z.boolean(),
  healthInfoSubmitted: z.boolean(),
  healthStatus: HealthStatus.nullable(),
});
export type ScreeningQueueItem = z.infer<typeof ScreeningQueueItem>;
export const ScreeningQueueResponse = paginated(ScreeningQueueItem);

export const ScreeningDetailView = ScreeningView.extend({
  profile: ProfileView.omit({ screening: true }),
});
export type ScreeningDetailView = z.infer<typeof ScreeningDetailView>;

/** Form Hasil Skrining (SOP Skrining Lampiran 1). Kuning/Merah always need a written directive. */
export const DecideScreeningRequest = z
  .object({
    examination: z.string().trim().min(3).max(4000),
    clinicalAssessment: z.string().trim().min(3).max(4000),
    healthStatus: HealthStatus,
    directive: ScreeningDirective,
    directiveNotes: z.string().trim().max(2000).optional(),
    location: z.string().trim().max(200).optional(),
  })
  .refine((d) => DIRECTIVES_BY_STATUS[d.healthStatus].includes(d.directive), {
    path: ["directive"],
    message: "Arahan tidak sesuai dengan status skrining",
  })
  .refine((d) => d.healthStatus === "HIJAU" || !!d.directiveNotes?.trim(), {
    path: ["directiveNotes"],
    message: "Catatan pembatasan, monitoring, atau rujukan wajib diisi",
  });
export type DecideScreeningRequest = z.infer<typeof DecideScreeningRequest>;
