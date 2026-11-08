import { z } from "zod";
import {
  DIRECTIVES_BY_STATUS,
  Eligibility,
  HealthStatus,
  HubTimezone,
  RedFlag,
  RegistrationStatus,
  ScreeningDirective,
  CommunicationPreference,
  RegistrationDocumentType,
  ScreeningStatus,
  Sex,
} from "./enums";
import { AgreementRecordView } from "./agreements";
import { LocalDate, paginated, PaginationQuery } from "./common";
import { InvoiceView, ProofUploadResponse } from "./invoices";
import { MembershipView } from "./membership";
import { ProgramView } from "./program";

export const RegisterProfileRequest = z.object({
  fullName: z.string().trim().min(2).max(150),
  birthDate: LocalDate,
  sex: Sex,
  hubId: z.uuid(),
});
export type RegisterProfileRequest = z.infer<typeof RegisterProfileRequest>;

export const DOCUMENT_MAX_BYTES = {
  KTP: 10 * 1024 * 1024,
  VIDEO_MOTIVASI: 150 * 1024 * 1024,
  DOKUMEN_KESEHATAN: 10 * 1024 * 1024,
} as const satisfies Record<RegistrationDocumentType, number>;
export const MOTIVATION_VIDEO_MAX_SECONDS = 5 * 60;

const documentFile = {
  fileName: z.string().trim().min(1).max(200),
};

export const DocumentUploadRequest = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("KTP"),
    ...documentFile,
    contentType: z.enum(["image/jpeg", "image/png"]),
    sizeBytes: z.number().int().positive().max(DOCUMENT_MAX_BYTES.KTP),
  }),
  z.object({
    type: z.literal("VIDEO_MOTIVASI"),
    ...documentFile,
    contentType: z.enum(["video/mp4", "video/quicktime"]),
    sizeBytes: z
      .number()
      .int()
      .positive()
      .max(DOCUMENT_MAX_BYTES.VIDEO_MOTIVASI),
  }),
  z.object({
    type: z.literal("DOKUMEN_KESEHATAN"),
    ...documentFile,
    contentType: z.enum(["image/jpeg", "image/png"]),
    sizeBytes: z
      .number()
      .int()
      .positive()
      .max(DOCUMENT_MAX_BYTES.DOKUMEN_KESEHATAN),
  }),
]);
export type DocumentUploadRequest = z.infer<typeof DocumentUploadRequest>;

export const DocumentUploadResponse = ProofUploadResponse.omit({
  proofId: true,
}).extend({ documentId: z.uuid() });
export type DocumentUploadResponse = z.infer<typeof DocumentUploadResponse>;

export const RegistrationDocumentView = z.object({
  documentId: z.uuid(),
  type: RegistrationDocumentType,
  fileName: z.string(),
  contentType: z.string(),
  uploadedAt: z.string(),
  downloadUrl: z
    .string()
    .nullable()
    .describe("Short-lived URL, only for Admin Hub"),
});
export type RegistrationDocumentView = z.infer<typeof RegistrationDocumentView>;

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

/** Ringkasan anamnesis on Form Hasil Skrining (SOP Skrining Lampiran 1), typed by the doctor at the Hub. */
export const ScreeningAnamnesis = z.object({
  complaintsGoals: z.string().trim().min(3).max(2000),
  relevantHistory: z.string().trim().max(2000),
  medicationsAllergies: z.string().trim().max(2000),
});
export type ScreeningAnamnesis = z.infer<typeof ScreeningAnamnesis>;

export const ScreeningView = z.object({
  screeningId: z.uuid(),
  status: ScreeningStatus,
  dueAt: z.string(),
  overdue: z.boolean(),
  healthInfoSubmitted: z.boolean(),
  healthInfo: HealthInfoView.nullable(),
  anamnesis: ScreeningAnamnesis.nullable(),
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
  hubTimezone: HubTimezone,
  fullName: z.string(),
  birthDate: z.string(),
  sex: Sex,
  phone: z.string().nullable(),
  createdAt: z.string(),
  verifiedAt: z.string().nullable(),
  rejectionReason: z.string().nullable(),
  reappliedAt: z
    .string()
    .nullable()
    .describe("Latest re-application after a rejection"),
  documents: z
    .array(RegistrationDocumentView)
    .describe("Latest uploaded file per type"),
  documentsComplete: z.boolean(),
  nik: z
    .string()
    .nullable()
    .describe("Recorded by Admin Hub from the KTP; masked for everyone else"),
  motivationNote: z
    .string()
    .nullable()
    .describe("Admin Hub's summary of the motivation video"),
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
  program: ProgramView.nullable().describe(
    "Order program, created when the agreements are complete",
  ),
});
export type ProfileView = z.infer<typeof ProfileView>;

export const RegistrationQueueSort = z.enum(["TERBARU", "TERLAMA", "NAMA"]);
export type RegistrationQueueSort = z.infer<typeof RegistrationQueueSort>;

export const RegistrationQueueQuery = PaginationQuery.extend({
  status: RegistrationStatus.optional().describe("Omit for every status"),
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe(
      "Part of the name, Member ID or phone number (0812… or +62812…), case-insensitive",
    ),
  hubId: z.uuid().optional().describe("One of the actor's hubs"),
  from: LocalDate.optional().describe("Registered on or after, hub time"),
  to: LocalDate.optional().describe("Registered on or before, hub time"),
  sort: RegistrationQueueSort.optional().describe(
    "Default: oldest submission first while waiting, otherwise latest change",
  ),
});
export type RegistrationQueueQuery = z.infer<typeof RegistrationQueueQuery>;

export const RegistrationQueueItem = z.object({
  profileId: z.uuid(),
  fullName: z.string(),
  hubId: z.uuid(),
  hubName: z.string().nullable(),
  status: RegistrationStatus,
  memberNumber: z.string().nullable(),
  phone: z.string().nullable(),
  documentsComplete: z.boolean(),
  reappliedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type RegistrationQueueItem = z.infer<typeof RegistrationQueueItem>;
export const RegistrationQueueResponse = paginated(
  RegistrationQueueItem,
).extend({
  counts: z
    .object({
      SEMUA: z.number().int(),
      MENUNGGU_VERIFIKASI: z.number().int(),
      TERVERIFIKASI: z.number().int(),
      DITOLAK: z.number().int(),
    })
    .describe("Matches per status for the same search, hub and dates"),
});
export type RegistrationQueueResponse = z.infer<
  typeof RegistrationQueueResponse
>;

/** Admin Hub reviews the motivation video first, then identifies the Calon Member from the KTP. */
export const VerifyRegistrationRequest = z.object({
  motivationNote: z.string().trim().min(10).max(1000),
  nik: z
    .string()
    .trim()
    .regex(/^\d{16}$/, "NIK terdiri dari 16 angka"),
  identityMatches: z.literal(true, {
    error: "Pastikan nama dan tanggal lahir sesuai KTP",
  }),
});
export type VerifyRegistrationRequest = z.infer<
  typeof VerifyRegistrationRequest
>;

export const RejectRequest = z.object({
  reason: z.string().trim().min(5).max(500),
});
export type RejectRequest = z.infer<typeof RejectRequest>;

export const ScreeningQueueFilter = z.enum([
  "SEMUA",
  "HARI_INI",
  "BELUM_DIJADWALKAN",
  "LEWAT_TENGGAT",
]);
export type ScreeningQueueFilter = z.infer<typeof ScreeningQueueFilter>;

export const ScreeningQueueSort = z.enum(["TERBARU", "TERLAMA"]);
export type ScreeningQueueSort = z.infer<typeof ScreeningQueueSort>;

export const ScreeningQueueQuery = PaginationQuery.extend({
  status: ScreeningStatus.default("MENUNGGU_SKRINING"),
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe("Part of the name or Member ID, case-insensitive"),
  filter: ScreeningQueueFilter.default("SEMUA").describe(
    "MENUNGGU_SKRINING only: visit today (hub time, earliest first), no visit yet, or past tenggat",
  ),
  healthStatus: HealthStatus.optional().describe("SELESAI only"),
  sort: ScreeningQueueSort.optional().describe(
    "By verification time (MENUNGGU_SKRINING) or decision time (SELESAI). Default: earliest tenggat, or latest decision. Ignored for HARI_INI",
  ),
});
export type ScreeningQueueQuery = z.infer<typeof ScreeningQueueQuery>;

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
  visit: z
    .object({
      startsAt: z.string(),
      officer: z.object({ userId: z.uuid(), name: z.string() }),
    })
    .nullable()
    .describe("The open SKRINING visit at the hub, if booked"),
});
export type ScreeningQueueItem = z.infer<typeof ScreeningQueueItem>;
export const ScreeningQueueResponse = paginated(ScreeningQueueItem);
export type ScreeningQueueResponse = z.infer<typeof ScreeningQueueResponse>;

export const ScreeningDetailView = ScreeningView.extend({
  profile: ProfileView.omit({ screening: true }),
});
export type ScreeningDetailView = z.infer<typeof ScreeningDetailView>;

/** Form Hasil Skrining (SOP Skrining Lampiran 1). Kuning/Merah always need a written directive. */
export const DecideScreeningRequest = z
  .object({
    anamnesis: ScreeningAnamnesis,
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

/** What the doctor reads while building the program; Admin Hub gets the status only. */
export const ProgramDetailView = ProgramView.extend({
  profile: ProfileView.omit({ program: true }),
});
export type ProgramDetailView = z.infer<typeof ProgramDetailView>;
