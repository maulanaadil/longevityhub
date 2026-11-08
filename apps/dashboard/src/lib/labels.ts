import type {
  Eligibility,
  HealthStatus,
  RegistrationStatus,
  Role,
  Sex,
} from "@repo/contracts";

import type { Tone } from "@repo/ui/web";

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

export const SEX_LABEL: Record<Sex, string> = {
  PEREMPUAN: "Perempuan",
  LAKI_LAKI: "Laki-laki",
};

export const HEALTH_STATUS_LABEL: Record<HealthStatus, string> = {
  HIJAU: "Hijau — Sehat",
  KUNING: "Kuning — Sehat dengan risiko",
  MERAH: "Merah — Sakit",
};

export const HEALTH_STATUS_TONE: Record<HealthStatus, Tone> = {
  HIJAU: "success",
  KUNING: "warning",
  MERAH: "danger",
};

export const ELIGIBILITY_LABEL: Record<Eligibility, string> = {
  LAYAK: "Layak",
  LAYAK_BERSYARAT: "Layak bersyarat",
  DITUNDA: "Ditunda sampai evaluasi",
  DIRUJUK: "Dirujuk",
};

export const ROLE_LABEL: Record<Role, string> = {
  SUPER_ADMIN_IT: "Super Admin IT",
  HUB_LEAD: "Hub Lead",
  ADMIN_CRM: "Admin CRM",
  DOKTER: "Dokter",
  HEALTH_COACH: "Health Coach",
  FINANCE: "Finance",
  MEMBER: "Member",
};

export const PERIOD_LABEL = { BULANAN: "Bulanan", TAHUNAN: "Tahunan" } as const;

export const PAYMENT_METHOD_LABEL = {
  TRANSFER_MANUAL: "Transfer manual",
  MIDTRANS: "Online (Midtrans)",
} as const;

export const INVOICE_STATUS_LABEL = {
  MENUNGGU_PEMBAYARAN: "Menunggu pembayaran",
  MENUNGGU_VERIFIKASI: "Menunggu verifikasi",
  LUNAS: "Lunas",
  DIBATALKAN: "Dibatalkan",
} as const;

export const INVOICE_STATUS_TONE = {
  MENUNGGU_PEMBAYARAN: "neutral",
  MENUNGGU_VERIFIKASI: "primary",
  LUNAS: "success",
  DIBATALKAN: "neutral",
} as const;

export const PROOF_STATUS_LABEL = {
  MENUNGGU_VERIFIKASI: "Sedang diperiksa",
  DITERIMA: "Diterima",
  DITOLAK: "Ditolak",
} as const;

export const PROOF_STATUS_TONE = {
  MENUNGGU_VERIFIKASI: "primary",
  DITERIMA: "success",
  DITOLAK: "danger",
} as const;

export const INVOICE_FILTERS = [
  { value: "MENUNGGU_VERIFIKASI", label: "Menunggu verifikasi" },
  { value: "MENUNGGU_PEMBAYARAN", label: "Menunggu pembayaran" },
  { value: "LUNAS", label: "Lunas" },
] as const;

export const COMMUNICATION_PREFERENCE_LABEL = {
  WHATSAPP: "WhatsApp",
  TELEPON: "Telepon",
  EMAIL: "Email",
} as const;

export const DIRECTIVE_LABEL = {
  LANJUT_ASESMEN: "Lanjut asesmen metabolik",
  LANJUT_DENGAN_MONITORING: "Lanjut dengan monitoring/pembatasan",
  TUNDA: "Tunda/hentikan",
  RUJUK: "Rujuk",
  TINDAK_LANJUT: "Tindak lanjut",
} as const;

export const SCHEDULE_TYPE_LABEL = {
  SKRINING: "Skrining awal di Hub",
  BASELINE: "Baseline / Longevity Assessment",
  MONITORING_MINGGU_6: "Monitoring minggu 6",
  MONITORING_MINGGU_12: "Monitoring minggu 12",
  ONBOARDING: "Onboarding",
  KONSULTASI: "Konsultasi",
  SESI_COACHING: "Sesi coaching",
} as const;

export const SCHEDULE_TYPE_COLOR = {
  SKRINING: "rose",
  BASELINE: "brand",
  MONITORING_MINGGU_6: "blue",
  MONITORING_MINGGU_12: "blue",
  ONBOARDING: "green",
  KONSULTASI: "orange",
  SESI_COACHING: "green",
} as const;

export const SCHEDULE_STATUS_LABEL = {
  TERJADWAL: "Terjadwal",
  SELESAI: "Selesai",
  DIBATALKAN: "Dibatalkan",
} as const;
export const SCHEDULE_STATUS_TONE = {
  TERJADWAL: "primary",
  SELESAI: "success",
  DIBATALKAN: "neutral",
} as const;

export const SCHEDULE_FILTERS = [
  { value: "TERJADWAL", label: "Mendatang" },
  { value: "SELESAI", label: "Selesai" },
  { value: "DIBATALKAN", label: "Dibatalkan" },
] as const;
