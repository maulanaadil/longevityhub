import type {
  Attendance,
  BillingPeriod,
  CommunicationPreference,
  Eligibility,
  HealthStatus,
  InvoiceStatus,
  MealTime,
  MembershipStatus,
  ProgramStatus,
  ProofStatus,
  RedFlag,
  RegistrationStatus,
  Role,
  ScheduleStatus,
  ScheduleType,
  ScreeningDirective,
  ScreeningStatus,
  Sex,
} from "@repo/contracts";

import type { Tone } from "@/components/status-pill";

export const STATUS_LABEL: Record<RegistrationStatus, string> = {
  MENUNGGU_VERIFIKASI: "Menunggu verifikasi",
  TERVERIFIKASI: "Terverifikasi",
  DITOLAK: "Ditolak",
};

export const STATUS_TONE: Record<RegistrationStatus, Tone> = {
  MENUNGGU_VERIFIKASI: "primary",
  TERVERIFIKASI: "success",
  DITOLAK: "danger",
};

export const STATUS_FILTERS: { value: RegistrationStatus; label: string }[] = [
  { value: "MENUNGGU_VERIFIKASI", label: "Menunggu" },
  { value: "TERVERIFIKASI", label: "Terverifikasi" },
  { value: "DITOLAK", label: "Ditolak" },
];

export const SCREENING_STATUS_LABEL: Record<ScreeningStatus, string> = {
  MENUNGGU_SKRINING: "Menunggu skrining",
  SELESAI: "Selesai",
};

export const SCREENING_FILTERS: { value: ScreeningStatus; label: string }[] = [
  { value: "MENUNGGU_SKRINING", label: "Menunggu" },
  { value: "SELESAI", label: "Selesai" },
];

export const HEALTH_STATUS_LABEL: Record<HealthStatus, string> = {
  HIJAU: "Hijau — Sehat",
  KUNING: "Kuning — Sehat dengan risiko",
  MERAH: "Merah — Sakit",
};

export const HEALTH_STATUS_HINT: Record<HealthStatus, string> = {
  HIJAU: "Tidak ditemukan kondisi yang menjadi hambatan mengikuti program.",
  KUNING: "Secara umum sehat, ada faktor risiko yang perlu dipantau.",
  MERAH: "Ada kondisi yang memerlukan penanganan atau tindak lanjut medis.",
};

export const HEALTH_STATUS_TONE: Record<HealthStatus, Tone> = {
  HIJAU: "success",
  KUNING: "warning",
  MERAH: "danger",
};

export const HEALTH_STATUS_OPTIONS = (Object.keys(HEALTH_STATUS_LABEL) as HealthStatus[]).map((value) => ({
  value,
  label: HEALTH_STATUS_LABEL[value],
  description: HEALTH_STATUS_HINT[value],
}));

export const DIRECTIVE_LABEL: Record<ScreeningDirective, string> = {
  LANJUT_ASESMEN: "Lanjut asesmen metabolik",
  LANJUT_DENGAN_MONITORING: "Lanjut dengan monitoring/pembatasan",
  TUNDA: "Tunda/hentikan",
  RUJUK: "Rujuk",
  TINDAK_LANJUT: "Tindak lanjut",
};

export const ELIGIBILITY_LABEL: Record<Eligibility, string> = {
  LAYAK: "Layak",
  LAYAK_BERSYARAT: "Layak bersyarat",
  DITUNDA: "Ditunda sampai evaluasi",
  DIRUJUK: "Dirujuk",
};

export const ELIGIBILITY_TONE: Record<Eligibility, Tone> = {
  LAYAK: "success",
  LAYAK_BERSYARAT: "primary",
  DITUNDA: "warning",
  DIRUJUK: "danger",
};

export const RED_FLAG_LABEL: Record<RedFlag, string> = {
  NYERI_DADA: "Nyeri dada",
  SESAK_BERAT: "Sesak napas berat",
  PINGSAN: "Pingsan",
  KELEMAHAN_MENDADAK: "Kelemahan mendadak",
};

export const SEX_LABEL: Record<Sex, string> = {
  PEREMPUAN: "Perempuan",
  LAKI_LAKI: "Laki-laki",
};

export const SEX_OPTIONS: { value: Sex; label: string }[] = [
  { value: "PEREMPUAN", label: SEX_LABEL.PEREMPUAN },
  { value: "LAKI_LAKI", label: SEX_LABEL.LAKI_LAKI },
];

export const ROLE_LABEL: Record<Role, string> = {
  SUPER_ADMIN_IT: "Super Admin IT",
  HUB_LEAD: "Hub Lead",
  ADMIN_CRM: "Admin CRM",
  DOKTER: "Dokter",
  HEALTH_COACH: "Health Coach",
  FINANCE: "Finance",
  MEMBER: "Member",
};

export const PERIOD_LABEL: Record<BillingPeriod, string> = { BULANAN: "Bulanan", TAHUNAN: "Tahunan" };
export const PER_PERIOD: Record<BillingPeriod, string> = { BULANAN: "/bulan", TAHUNAN: "/tahun" };

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  MENUNGGU_PEMBAYARAN: "Menunggu pembayaran",
  MENUNGGU_VERIFIKASI: "Menunggu verifikasi",
  LUNAS: "Lunas",
  DIBATALKAN: "Dibatalkan",
};

export const INVOICE_STATUS_TONE: Record<InvoiceStatus, Tone> = {
  MENUNGGU_PEMBAYARAN: "warning",
  MENUNGGU_VERIFIKASI: "primary",
  LUNAS: "success",
  DIBATALKAN: "neutral",
};

export const INVOICE_FILTERS: { value: InvoiceStatus; label: string }[] = [
  { value: "MENUNGGU_VERIFIKASI", label: "Verifikasi" },
  { value: "MENUNGGU_PEMBAYARAN", label: "Belum bayar" },
  { value: "LUNAS", label: "Lunas" },
];

export const PROOF_STATUS_LABEL: Record<ProofStatus, string> = {
  MENUNGGU_VERIFIKASI: "Sedang diperiksa",
  DITERIMA: "Diterima",
  DITOLAK: "Ditolak",
};

export const PROOF_STATUS_TONE: Record<ProofStatus, Tone> = {
  MENUNGGU_VERIFIKASI: "primary",
  DITERIMA: "success",
  DITOLAK: "danger",
};

export const COMMUNICATION_PREFERENCE_LABEL: Record<CommunicationPreference, string> = {
  WHATSAPP: "WhatsApp",
  TELEPON: "Telepon",
  EMAIL: "Email",
};

export const COMMUNICATION_PREFERENCE_OPTIONS = (
  Object.keys(COMMUNICATION_PREFERENCE_LABEL) as CommunicationPreference[]
).map((value) => ({ value, label: COMMUNICATION_PREFERENCE_LABEL[value] }));

export const MEMBERSHIP_STATUS_LABEL: Record<MembershipStatus, string> = {
  AKTIF: "Aktif",
  BERAKHIR: "Berakhir",
};

export const MEMBERSHIP_STATUS_TONE: Record<MembershipStatus, Tone> = {
  AKTIF: "success",
  BERAKHIR: "neutral",
};

export const SCHEDULE_TYPE_LABEL: Record<ScheduleType, string> = {
  SKRINING: "Skrining awal di Hub",
  BASELINE: "Baseline / Longevity Assessment",
  MONITORING_MINGGU_6: "Monitoring minggu 6",
  MONITORING_MINGGU_12: "Monitoring minggu 12",
  ONBOARDING: "Onboarding",
  KONSULTASI: "Konsultasi",
  SESI_COACHING: "Sesi coaching",
};

export const SCHEDULE_TYPE_OPTIONS = (Object.keys(SCHEDULE_TYPE_LABEL) as ScheduleType[])
  .filter((value) => value !== "SESI_COACHING")
  .map((value) => ({ value, label: SCHEDULE_TYPE_LABEL[value] }));

export const SCHEDULE_STATUS_LABEL: Record<ScheduleStatus, string> = {
  TERJADWAL: "Terjadwal",
  SELESAI: "Selesai",
  DIBATALKAN: "Dibatalkan",
};

export const SCHEDULE_STATUS_TONE: Record<ScheduleStatus, Tone> = {
  TERJADWAL: "primary",
  SELESAI: "success",
  DIBATALKAN: "neutral",
};

export const ATTENDANCE_TONE: Record<Attendance, Tone> = {
  HADIR: "success",
  TIDAK_HADIR: "danger",
  IZIN: "warning",
};

export const PROGRAM_STATUS_LABEL: Record<ProgramStatus, string> = {
  MENUNGGU_PROGRAM: "Order program",
  MENUNGGU_PERSETUJUAN: "Menunggu persetujuan member",
  PERLU_REVISI: "Perlu revisi",
  PILIH_COACH: "Memilih Health Coach",
  MENUNGGU_JADWAL: "Perlu jadwal pelaksanaan",
  BERJALAN: "Program berjalan",
};

export const PROGRAM_STATUS_TONE: Record<ProgramStatus, Tone> = {
  MENUNGGU_PROGRAM: "primary",
  MENUNGGU_PERSETUJUAN: "neutral",
  PERLU_REVISI: "warning",
  PILIH_COACH: "neutral",
  MENUNGGU_JADWAL: "primary",
  BERJALAN: "success",
};

export const MEAL_TIME_LABEL: Record<MealTime, string> = {
  PAGI: "Pagi",
  SIANG: "Siang",
  MALAM: "Malam",
};
