import { z } from "zod";

/**
 * Stored enum values are Bahasa Indonesia (see docs/architecture/glossary.md).
 * Type names stay in English.
 */

export const Role = z.enum([
  "SUPER_ADMIN_IT",
  "HUB_LEAD",
  "ADMIN_CRM",
  "DOKTER",
  "HEALTH_COACH",
  "FINANCE",
  "MEMBER",
]);
export type Role = z.infer<typeof Role>;

/** Roles that must have MFA and that act on behalf of a hub. */
export const STAFF_ROLES = [
  "SUPER_ADMIN_IT",
  "HUB_LEAD",
  "ADMIN_CRM",
  "DOKTER",
  "HEALTH_COACH",
  "FINANCE",
] as const satisfies readonly Role[];
export type StaffRole = (typeof STAFF_ROLES)[number];

/** Roles whose assignment is scoped to a hub (SUPER_ADMIN_IT and MEMBER are not). */
export const HUB_SCOPED_ROLES = [
  "HUB_LEAD",
  "ADMIN_CRM",
  "DOKTER",
  "HEALTH_COACH",
  "FINANCE",
] as const satisfies readonly Role[];

export const isStaffRole = (role: Role): role is StaffRole =>
  (STAFF_ROLES as readonly Role[]).includes(role);

export const AccountStatus = z.enum([
  "DIUNDANG",
  "AKTIF",
  "TERKUNCI",
  "NONAKTIF",
]);
export type AccountStatus = z.infer<typeof AccountStatus>;

export const HubStatus = z.enum(["AKTIF", "NONAKTIF"]);
export type HubStatus = z.infer<typeof HubStatus>;

export const HubTimezone = z.enum([
  "Asia/Jakarta",
  "Asia/Makassar",
  "Asia/Jayapura",
]);
export type HubTimezone = z.infer<typeof HubTimezone>;

export const RegistrationStatus = z.enum([
  "BELUM_LENGKAP",
  "MENUNGGU_REVIEW",
  "PERLU_PERBAIKAN",
  "TERVERIFIKASI",
  "DITOLAK",
]);
export type RegistrationStatus = z.infer<typeof RegistrationStatus>;

export const RegistrationSection = z.enum([
  "hub",
  "identity",
  "contact",
  "address",
  "community-origin",
  "preferences",
  "interest",
  "emergency-contacts",
  "documents",
  "consents",
]);
export type RegistrationSection = z.infer<typeof RegistrationSection>;

export const Sex = z.enum(["LAKI_LAKI", "PEREMPUAN"]);
export type Sex = z.infer<typeof Sex>;

export const IdentityType = z.enum(["KTP", "PASPOR", "KITAS", "LAINNYA"]);
export type IdentityType = z.infer<typeof IdentityType>;

export const ContactChannel = z.enum([
  "TELEPON",
  "WHATSAPP",
  "TATAP_MUKA",
  "EMAIL",
  "LAINNYA",
]);
export type ContactChannel = z.infer<typeof ContactChannel>;

export const PreferredChannel = z.enum(["TELEPON", "WHATSAPP", "EMAIL"]);
export type PreferredChannel = z.infer<typeof PreferredChannel>;

export const ReferralSource = z.enum([
  "TEMAN_KELUARGA",
  "KOMUNITAS",
  "MEDIA_SOSIAL",
  "ACARA",
  "TENAGA_KESEHATAN",
  "LAINNYA",
]);
export type ReferralSource = z.infer<typeof ReferralSource>;

export const ConsentType = z.enum([
  "PRIVASI",
  "KOMUNIKASI",
  "FOTO",
  "HAK_KEWAJIBAN",
  "PROGRAM",
]);
export type ConsentType = z.infer<typeof ConsentType>;

export const ConsentDecision = z.enum(["SETUJU", "TIDAK_SETUJU"]);
export type ConsentDecision = z.infer<typeof ConsentDecision>;

export const ConsentSigner = z.enum(["MEMBER", "WALI"]);
export type ConsentSigner = z.infer<typeof ConsentSigner>;

export const ConsentMethod = z.enum(["DIGITAL", "KERTAS", "LISAN_TERCATAT"]);
export type ConsentMethod = z.infer<typeof ConsentMethod>;

export const DocumentType = z.enum(["IDENTITAS", "LAINNYA"]);
export type DocumentType = z.infer<typeof DocumentType>;

export const ReviewResult = z.enum(["DISETUJUI", "PERLU_PERBAIKAN", "DITOLAK"]);
export type ReviewResult = z.infer<typeof ReviewResult>;

export const DuplicateMatchType = z.enum([
  "IDENTITAS",
  "TELEPON",
  "EMAIL",
  "NAMA_TANGGAL_LAHIR",
]);
export type DuplicateMatchType = z.infer<typeof DuplicateMatchType>;

export const DuplicateStatus = z.enum([
  "PERLU_REVIEW",
  "BUKAN_DUPLIKAT",
  "GUNAKAN_PROFIL_LAMA",
]);
export type DuplicateStatus = z.infer<typeof DuplicateStatus>;

export const GapSide = z.enum(["MEMBER", "ADMIN"]);
export type GapSide = z.infer<typeof GapSide>;

export const GapStatus = z.enum(["TERBUKA", "SELESAI", "DIBATALKAN"]);
export type GapStatus = z.infer<typeof GapStatus>;

export const CorrectionStatus = z.enum(["DIAJUKAN", "DISETUJUI", "DITOLAK"]);
export type CorrectionStatus = z.infer<typeof CorrectionStatus>;

/** Registration requirement codes (aturan_registrasi). */
export const RequirementCode = z.enum([
  "PROFIL_WAJIB",
  "IDENTITAS",
  "DOKUMEN_IDENTITAS",
  "KONTAK_DARURAT",
  "PERSETUJUAN_WAJIB",
  "HAK_KEWAJIBAN_DIBACA",
  "KONTAK_TERVERIFIKASI",
  "IDENTITAS_DIPERIKSA",
  "TEACH_BACK",
  "TIDAK_ADA_DUPLIKAT_TERBUKA",
]);
export type RequirementCode = z.infer<typeof RequirementCode>;
