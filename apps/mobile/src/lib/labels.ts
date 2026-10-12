import type {
  ConsentType,
  IdentityType,
  PreferredChannel,
  ReferralSource,
  RegistrationStatus,
  Role,
  Sex,
} from "@repo/contracts";

export const STATUS_LABEL: Record<RegistrationStatus, string> = {
  BELUM_LENGKAP: "Belum lengkap",
  MENUNGGU_REVIEW: "Menunggu ditinjau",
  PERLU_PERBAIKAN: "Perlu perbaikan",
  TERVERIFIKASI: "Terverifikasi",
  DITOLAK: "Ditolak",
};

export const STATUS_HINT: Record<RegistrationStatus, string> = {
  BELUM_LENGKAP: "Lengkapi semua bagian, lalu kirim pendaftaran untuk ditinjau petugas Hub.",
  MENUNGGU_REVIEW: "Petugas Hub sedang meninjau data Anda. Data tidak dapat diubah selama peninjauan.",
  PERLU_PERBAIKAN: "Petugas meminta beberapa perbaikan. Perbarui bagian yang ditandai, lalu kirim ulang.",
  TERVERIFIKASI: "Selamat, Anda resmi menjadi Member ILCH.",
  DITOLAK: "Pendaftaran tidak dapat dilanjutkan. Hubungi Hub untuk informasi lebih lanjut.",
};

export const SEX_OPTIONS: { value: Sex; label: string }[] = [
  { value: "PEREMPUAN", label: "Perempuan" },
  { value: "LAKI_LAKI", label: "Laki-laki" },
];

export const IDENTITY_OPTIONS: { value: IdentityType; label: string }[] = [
  { value: "KTP", label: "KTP" },
  { value: "PASPOR", label: "Paspor" },
  { value: "KITAS", label: "KITAS" },
  { value: "LAINNYA", label: "Lainnya" },
];

export const REFERRAL_OPTIONS: { value: ReferralSource; label: string }[] = [
  { value: "KOMUNITAS", label: "Komunitas" },
  { value: "TEMAN_KELUARGA", label: "Teman / keluarga" },
  { value: "MEDIA_SOSIAL", label: "Media sosial" },
  { value: "ACARA", label: "Acara" },
  { value: "TENAGA_KESEHATAN", label: "Tenaga kesehatan" },
  { value: "LAINNYA", label: "Lainnya" },
];

export const CHANNEL_OPTIONS: { value: PreferredChannel; label: string }[] = [
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "TELEPON", label: "Telepon" },
  { value: "EMAIL", label: "Email" },
];

export const CONSENT_LABEL: Record<ConsentType, string> = {
  PRIVASI: "Privasi data",
  HAK_KEWAJIBAN: "Hak & kewajiban",
  KOMUNIKASI: "Komunikasi",
  FOTO: "Foto & dokumentasi",
  PROGRAM: "Program",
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

export const MATCH_LABEL: Record<string, string> = {
  IDENTITAS: "Nomor identitas sama",
  TELEPON: "Nomor telepon sama",
  EMAIL: "Email sama",
  NAMA_TANGGAL_LAHIR: "Nama & tanggal lahir mirip",
};
