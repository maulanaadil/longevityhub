import { z } from "zod";
import {
  ConsentDecision,
  ConsentSigner,
  ConsentType,
  ContactChannel,
  CorrectionStatus,
  DocumentType,
  DuplicateMatchType,
  DuplicateStatus,
  GapSide,
  IdentityType,
  PreferredChannel,
  ReferralSource,
  RegistrationSection,
  RegistrationStatus,
  RequirementCode,
  ReviewResult,
  Sex,
} from "./enums";
import { LocalDate, paginated } from "./common";

export const HubSection = z.object({ hubId: z.uuid() });

export const IdentitySection = z.object({
  fullName: z.string().trim().min(2).max(150),
  nickname: z.string().trim().max(60).optional(),
  birthDate: LocalDate,
  sex: Sex,
  identityType: IdentityType,
  identityNumber: z.string().trim().min(5).max(40),
});

export const ContactSection = z.object({
  phone: z.string().trim().min(8).max(20),
  email: z.email().nullable().optional(),
});

export const AddressSection = z.object({
  address: z.string().trim().min(5).max(500),
  city: z.string().trim().min(2).max(120),
  province: z.string().trim().min(2).max(120),
  postalCode: z.string().trim().max(10).optional(),
});

export const CommunityOriginSection = z.object({
  communityOrInstitution: z.string().trim().max(200).optional(),
  coordinator: z.string().trim().max(150).optional(),
  otherCommunities: z.string().trim().max(500).optional(),
});

export const PreferencesSection = z.object({
  preferredChannel: PreferredChannel,
  preferredContactTime: z.string().trim().max(100).optional(),
  language: z.string().trim().max(30).default("id"),
  accessibilityNeeds: z.string().trim().max(500).optional(),
});

export const InterestSection = z.object({
  interestedPackage: z.string().trim().max(150).optional(),
  referralSource: ReferralSource,
  referrerName: z.string().trim().max(150).optional(),
});

export const SECTION_SCHEMAS = {
  hub: HubSection,
  identity: IdentitySection,
  contact: ContactSection,
  address: AddressSection,
  "community-origin": CommunityOriginSection,
  preferences: PreferencesSection,
  interest: InterestSection,
} as const;
export type EditableSection = keyof typeof SECTION_SCHEMAS;
export const EditableSection = z.enum(
  Object.keys(SECTION_SCHEMAS) as [EditableSection, ...EditableSection[]],
);

export const EmergencyContactInput = z.object({
  name: z.string().trim().min(2).max(150),
  relationship: z.string().trim().min(2).max(60),
  phone: z.string().trim().min(8).max(20),
  sharedContactReason: z.string().trim().max(300).optional(),
});

export const EmergencyContactView = EmergencyContactInput.extend({
  id: z.uuid(),
  verifiedAt: z.string().nullable(),
});

export const DocumentUploadRequest = z.object({
  type: DocumentType,
  fileName: z.string().trim().min(1).max(200),
  contentType: z.enum(["application/pdf", "image/jpeg", "image/png"]),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(10 * 1024 * 1024),
});

export const DocumentUploadResponse = z.object({
  documentId: z.uuid(),
  uploadUrl: z.string(),
  method: z
    .enum(["PUT", "POST"])
    .describe(
      "Use exactly this method (PUT on GCS, POST on the local emulator)",
    ),
  headers: z.record(z.string(), z.string()),
  expiresAt: z.string(),
});

export const DocumentView = z.object({
  id: z.uuid(),
  type: DocumentType,
  fileName: z.string(),
  contentType: z.string(),
  sizeBytes: z.number(),
  uploadedAt: z.string().nullable(),
});

export const ConsentTextView = z.object({
  id: z.uuid(),
  type: ConsentType,
  version: z.number().int(),
  title: z.string(),
  body: z.string(),
  mandatory: z.boolean(),
  effectiveFrom: z.string(),
  effectiveTo: z.string().nullable(),
  draft: z.boolean(),
});

export const CreateConsentTextRequest = z.object({
  type: ConsentType,
  title: z.string().trim().min(3).max(200),
  body: z.string().trim().min(10),
  mandatory: z.boolean(),
  effectiveFrom: z.iso.datetime({ offset: true }),
});

export const ConsentDecisionInput = z.object({
  consentTextId: z.uuid(),
  decision: ConsentDecision,
  signer: ConsentSigner.default("MEMBER"),
  signerName: z.string().trim().max(150).optional(),
});

export const RecordConsentsRequest = z.object({
  decisions: z.array(ConsentDecisionInput).min(1),
  deviceInfo: z.string().max(300).optional(),
});

export const ConsentView = z.object({
  id: z.uuid(),
  consentTextId: z.uuid(),
  type: ConsentType,
  version: z.number().int(),
  decision: ConsentDecision,
  signer: ConsentSigner,
  decidedAt: z.string(),
  withdrawnAt: z.string().nullable(),
  teachBackConfirmed: z.boolean(),
});

export const GapView = z.object({
  code: RequirementCode,
  side: GapSide,
  description: z.string(),
  picUserId: z.uuid().nullable(),
  dueAt: z.string().nullable(),
});

export const RegistrationView = z.object({
  profileId: z.uuid(),
  userId: z.uuid().nullable(),
  status: RegistrationStatus,
  memberNumber: z.string().nullable(),
  hubId: z.uuid().nullable(),
  sections: z.object({
    identity: IdentitySection.partial()
      .extend({ identityNumberMasked: z.string().nullable() })
      .omit({
        identityNumber: true,
      }),
    contact: z.object({
      phone: z.string().nullable(),
      phoneVerifiedAt: z.string().nullable(),
      email: z.string().nullable(),
    }),
    address: AddressSection.partial(),
    communityOrigin: CommunityOriginSection.partial(),
    preferences: PreferencesSection.partial(),
    interest: InterestSection.partial(),
  }),
  emergencyContacts: z.array(EmergencyContactView),
  documents: z.array(DocumentView),
  consents: z.array(ConsentView),
  gaps: z.array(GapView),
  fixRequest: z
    .object({
      round: z.number().int(),
      notes: z.record(z.string(), z.string()),
      requestedAt: z.string(),
    })
    .nullable(),
  editableSections: z.array(RegistrationSection),
  submittedAt: z.string().nullable(),
  reviewDueAt: z.string().nullable(),
  verifiedAt: z.string().nullable(),
  version: z.number().int(),
});
export type RegistrationView = z.infer<typeof RegistrationView>;

export const RegistrationQueueQuery = z.object({
  status: RegistrationStatus.optional(),
  hubId: z.uuid().optional(),
  overdue: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const RegistrationQueueItem = z.object({
  profileId: z.uuid(),
  fullName: z.string().nullable(),
  hubId: z.uuid().nullable(),
  status: RegistrationStatus,
  submittedAt: z.string().nullable(),
  reviewDueAt: z.string().nullable(),
  overdue: z.boolean(),
  reviewerId: z.uuid().nullable(),
  openDuplicates: z.number().int(),
  round: z.number().int(),
});
export const RegistrationQueueResponse = paginated(RegistrationQueueItem);

export const ReviewRoundView = z.object({
  id: z.uuid(),
  round: z.number().int(),
  reviewerId: z.uuid().nullable(),
  result: ReviewResult.nullable(),
  notes: z.record(z.string(), z.string()).nullable(),
  reason: z.string().nullable(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
});

export const DuplicateCandidateView = z.object({
  id: z.uuid(),
  profileId: z.uuid(),
  matchedProfileId: z.uuid(),
  matchType: DuplicateMatchType,
  score: z.number(),
  status: DuplicateStatus,
  reason: z.string().nullable(),
  matchedProfile: z
    .object({
      fullName: z.string().nullable(),
      memberNumber: z.string().nullable(),
      status: RegistrationStatus,
      hubId: z.uuid().nullable(),
    })
    .nullable(),
});

export const StaffRegistrationView = RegistrationView.extend({
  identityNumber: z
    .string()
    .nullable()
    .describe("Only for ADMIN_CRM / HUB_LEAD"),
  reviews: z.array(ReviewRoundView),
  duplicates: z.array(DuplicateCandidateView),
  currentRound: z.number().int(),
  reviewerId: z.uuid().nullable(),
});

export const ContactLogRequest = z.object({
  channel: ContactChannel,
  outcome: z.string().trim().min(2).max(200),
  notes: z.string().trim().max(1000).optional(),
  contactVerified: z.boolean().default(false),
});

export const TeachBackRequest = z.object({
  understood: z.literal(true),
  notes: z.string().trim().max(1000).optional(),
});

export const IdentityCheckRequest = z.object({
  checked: z.literal(true),
  notes: z.string().trim().max(1000).optional(),
});

export const RequestFixesRequest = z.object({
  notes: z
    .partialRecord(RegistrationSection, z.string().trim().min(3).max(500))
    .refine(
      (n) => Object.keys(n).length > 0,
      "Minimal satu bagian harus diberi catatan",
    ),
});

export const RejectRequest = z.object({
  reason: z.string().trim().min(5).max(500),
});

export const ResolveDuplicateRequest = z.object({
  resolution: z.enum(["BUKAN_DUPLIKAT", "GUNAKAN_PROFIL_LAMA"]),
  reason: z.string().trim().min(5).max(500),
});

export const ApproveResponse = z.object({
  profileId: z.uuid(),
  memberNumber: z.string(),
  status: z.literal("TERVERIFIKASI"),
});

export const CorrectionRequestInput = z.object({
  section: EditableSection,
  proposedValue: z.record(z.string(), z.unknown()),
  reason: z.string().trim().min(5).max(500),
});

export const CorrectionView = z.object({
  id: z.uuid(),
  profileId: z.uuid(),
  section: EditableSection,
  currentValue: z.record(z.string(), z.unknown()).nullable(),
  proposedValue: z.record(z.string(), z.unknown()),
  reason: z.string(),
  status: CorrectionStatus,
  decidedBy: z.uuid().nullable(),
  decidedAt: z.string().nullable(),
  createdAt: z.string(),
});

export const DecideCorrectionRequest = z.object({
  decision: z.enum(["DISETUJUI", "DITOLAK"]),
  notes: z.string().trim().max(500).optional(),
});

export const ProfileSummary = z.object({
  profileId: z.uuid(),
  memberNumber: z.string().nullable(),
  fullName: z.string().nullable(),
  hubId: z.uuid().nullable(),
  registrationStatus: RegistrationStatus,
});
