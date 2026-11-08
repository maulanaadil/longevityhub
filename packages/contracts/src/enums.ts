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

export const HUB_TIMEZONE_LABEL: Record<HubTimezone, string> = {
  "Asia/Jakarta": "WIB",
  "Asia/Makassar": "WITA",
  "Asia/Jayapura": "WIT",
};

/** Indonesia observes no daylight saving, so each hub zone is a fixed UTC offset. */
export const HUB_TIMEZONE_OFFSET_MINUTES: Record<HubTimezone, number> = {
  "Asia/Jakarta": 7 * 60,
  "Asia/Makassar": 8 * 60,
  "Asia/Jayapura": 9 * 60,
};

export const RegistrationStatus = z.enum([
  "MENUNGGU_VERIFIKASI",
  "TERVERIFIKASI",
  "DITOLAK",
]);
export type RegistrationStatus = z.infer<typeof RegistrationStatus>;

export const Sex = z.enum(["LAKI_LAKI", "PEREMPUAN"]);
export type Sex = z.infer<typeof Sex>;

/** Uploaded by the Calon Member before Admin Hub verifies the registration. */
export const RegistrationDocumentType = z.enum([
  "KTP",
  "VIDEO_MOTIVASI",
  "DOKUMEN_KESEHATAN",
]);
export type RegistrationDocumentType = z.infer<typeof RegistrationDocumentType>;
/** DOKUMEN_KESEHATAN (surat dokter) is optional, attached when re-applying after a rejection. */
export const REQUIRED_REGISTRATION_DOCUMENTS = [
  "KTP",
  "VIDEO_MOTIVASI",
] as const satisfies readonly RegistrationDocumentType[];

export const ScreeningStatus = z.enum(["MENUNGGU_SKRINING", "SELESAI"]);
export type ScreeningStatus = z.infer<typeof ScreeningStatus>;

/** SOP Skrining Kesehatan §6: ditetapkan hanya oleh Dokter. */
export const HealthStatus = z.enum(["HIJAU", "KUNING", "MERAH"]);
export type HealthStatus = z.infer<typeof HealthStatus>;

/** Arahan pada Form Hasil Skrining (Lampiran 1). */
export const ScreeningDirective = z.enum([
  "LANJUT_ASESMEN",
  "LANJUT_DENGAN_MONITORING",
  "TUNDA",
  "RUJUK",
  "TINDAK_LANJUT",
]);
export type ScreeningDirective = z.infer<typeof ScreeningDirective>;

export const DIRECTIVES_BY_STATUS: Record<
  HealthStatus,
  readonly ScreeningDirective[]
> = {
  HIJAU: ["LANJUT_ASESMEN"],
  KUNING: ["LANJUT_DENGAN_MONITORING"],
  MERAH: ["TUNDA", "RUJUK", "TINDAK_LANJUT"],
};

/** SOP Registrasi §7 kelayakan, derived from the doctor's status + arahan. */
export const Eligibility = z.enum([
  "LAYAK",
  "LAYAK_BERSYARAT",
  "DITUNDA",
  "DIRUJUK",
]);
export type Eligibility = z.infer<typeof Eligibility>;

export const eligibilityOf = (
  status: HealthStatus,
  directive: ScreeningDirective,
): Eligibility => {
  if (status === "HIJAU") return "LAYAK";
  if (status === "KUNING") return "LAYAK_BERSYARAT";
  return directive === "RUJUK" ? "DIRUJUK" : "DITUNDA";
};

/** Tanda bahaya from the Paspor Sehat safety page; any of them means stop and contact staff. */
export const RedFlag = z.enum([
  "NYERI_DADA",
  "SESAK_BERAT",
  "PINGSAN",
  "KELEMAHAN_MENDADAK",
]);
export type RedFlag = z.infer<typeof RedFlag>;

export const BillingPeriod = z.enum(["BULANAN", "TAHUNAN"]);
export type BillingPeriod = z.infer<typeof BillingPeriod>;

/** SOP Registrasi langkah 7–8 and §5: documents the member accepts before payment. */
export const AgreementType = z.enum([
  "HAK_KEWAJIBAN",
  "PRIVASI_DATA",
  "KEIKUTSERTAAN_PROGRAM",
  "KANAL_KOMUNITAS",
]);
export type AgreementType = z.infer<typeof AgreementType>;

/** SOP Registrasi langkah 9: paid status never without a verified proof. */
export const InvoiceStatus = z.enum([
  "MENUNGGU_PEMBAYARAN",
  "MENUNGGU_VERIFIKASI",
  "LUNAS",
  "DIBATALKAN",
]);
export type InvoiceStatus = z.infer<typeof InvoiceStatus>;

export const ProofStatus = z.enum([
  "MENUNGGU_VERIFIKASI",
  "DITERIMA",
  "DITOLAK",
]);
export type ProofStatus = z.infer<typeof ProofStatus>;

export const PaymentMethod = z.enum(["TRANSFER_MANUAL", "MIDTRANS"]);
export type PaymentMethod = z.infer<typeof PaymentMethod>;

export const CommunicationPreference = z.enum(["WHATSAPP", "TELEPON", "EMAIL"]);
export type CommunicationPreference = z.infer<typeof CommunicationPreference>;

/** Derived from the membership dates in the hub's timezone. */
export const MembershipStatus = z.enum(["AKTIF", "BERAKHIR"]);
export type MembershipStatus = z.infer<typeof MembershipStatus>;

/** SKRINING is the in-person screening visit at the hub; SESI_COACHING is the weekly 1:1 the member books; the rest follow SOP Registrasi langkah 11. */
export const ScheduleType = z.enum([
  "SKRINING",
  "BASELINE",
  "MONITORING_MINGGU_6",
  "MONITORING_MINGGU_12",
  "ONBOARDING",
  "KONSULTASI",
  "SESI_COACHING",
]);
export type ScheduleType = z.infer<typeof ScheduleType>;

export const ScheduleStatus = z.enum(["TERJADWAL", "SELESAI", "DIBATALKAN"]);
export type ScheduleStatus = z.infer<typeof ScheduleStatus>;

export const Attendance = z.enum(["HADIR", "TIDAK_HADIR", "IZIN"]);
export type Attendance = z.infer<typeof Attendance>;

/** The eight Paspor Sehat baseline domains (SRS M1.2, Paspor pp. 6–10), in print order. */
export const BaselineDomain = z.enum([
  "INDEKS_TUBUH",
  "AKTIVITAS_HARIAN",
  "EXERCISE_KEMAMPUAN_FISIK",
  "TIDUR",
  "POLA_MAKAN",
  "NUTRISI_KHUSUS",
  "STATUS_PSIKOLOGIS",
  "SOCIAL_ENGAGEMENT",
]);
export type BaselineDomain = z.infer<typeof BaselineDomain>;

/** Missing data is recorded with a reason, never estimated (SRS M1.2). */
export const BaselineDataStatus = z.enum([
  "TERSEDIA",
  "BELUM_DIUKUR",
  "TIDAK_BERLAKU",
]);
export type BaselineDataStatus = z.infer<typeof BaselineDataStatus>;

/**
 * Order program, from the completed agreements to the running program. PERLU_REVISI means the member
 * rejected the doctor's program with a reason; MENUNGGU_JADWAL waits for Admin Hub's implementation schedule.
 */
export const ProgramStatus = z.enum([
  "MENUNGGU_PROGRAM",
  "MENUNGGU_PERSETUJUAN",
  "PERLU_REVISI",
  "PILIH_COACH",
  "MENUNGGU_JADWAL",
  "BERJALAN",
]);
export type ProgramStatus = z.infer<typeof ProgramStatus>;

export const ProgramDecision = z.enum(["DISETUJUI", "DITOLAK"]);
export type ProgramDecision = z.infer<typeof ProgramDecision>;

/** Pola makan in the program follows the baseline rows Pagi, Siang and Malam. */
export const MealTime = z.enum(["PAGI", "SIANG", "MALAM"]);
export type MealTime = z.infer<typeof MealTime>;

export const NotificationType = z.enum([
  "ORDER_PROGRAM",
  "PROGRAM_SIAP_DITINJAU",
  "PROGRAM_DITOLAK",
  "PROGRAM_DISETUJUI",
  "PERLU_JADWAL_PELAKSANAAN",
  "PROGRAM_BERJALAN",
  "SESI_KOMUNITAS",
  "SESI_KOMUNITAS_DIUBAH",
  "PEMBAYARAN_PERLU_REFUND",
]);
export type NotificationType = z.infer<typeof NotificationType>;
