import { z } from "zod";

/** Stable, English error codes. User-facing text is Bahasa Indonesia (ERROR_TITLES). */
export const ErrorCode = z.enum([
  "VALIDATION_FAILED",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "VERSION_CONFLICT",
  "PRECONDITION_REQUIRED",
  "IDEMPOTENCY_KEY_REQUIRED",
  "IDEMPOTENCY_KEY_REUSED",
  "IDEMPOTENCY_IN_PROGRESS",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
  "UPSTREAM_UNAVAILABLE",
  // identity
  "INVALID_CREDENTIALS",
  "ACCOUNT_LOCKED",
  "ACCOUNT_DISABLED",
  "MFA_REQUIRED",
  "MFA_ENROLLMENT_REQUIRED",
  "MFA_ALREADY_ENABLED",
  "INVALID_MFA_CODE",
  "PHONE_ALREADY_REGISTERED",
  "EMAIL_ALREADY_REGISTERED",
  "INVALID_PHONE",
  "WEAK_PASSWORD",
  "INVALID_REFRESH_TOKEN",
  "INVITATION_INVALID",
  "ROLE_GRANT_FORBIDDEN",
  "HUB_NOT_FOUND",
  "HUB_CODE_TAKEN",
  // member
  "REGISTRATION_NOT_FOUND",
  "REGISTRATION_ALREADY_EXISTS",
  "INVALID_STATUS_TRANSITION",
  "SELF_APPROVAL_FORBIDDEN",
  "SCREENING_NOT_FOUND",
  "HEALTH_INFO_REQUIRED",
  "PACKAGE_NOT_FOUND",
  "PACKAGE_CODE_TAKEN",
  "NOT_ELIGIBLE",
  "AGREEMENT_OUTDATED",
  "AGREEMENT_INCOMPLETE",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

export const ERROR_TITLES: Record<ErrorCode, string> = {
  VALIDATION_FAILED: "Data yang dikirim tidak valid",
  UNAUTHENTICATED: "Silakan masuk terlebih dahulu",
  FORBIDDEN: "Anda tidak memiliki akses untuk tindakan ini",
  NOT_FOUND: "Data tidak ditemukan",
  CONFLICT: "Permintaan bertentangan dengan data yang ada",
  VERSION_CONFLICT:
    "Data sudah diubah oleh pengguna lain, muat ulang lalu coba lagi",
  PRECONDITION_REQUIRED: "Versi data (If-Match) wajib dikirim",
  IDEMPOTENCY_KEY_REQUIRED: "Header Idempotency-Key wajib dikirim",
  IDEMPOTENCY_KEY_REUSED:
    "Idempotency-Key sudah dipakai untuk permintaan berbeda",
  IDEMPOTENCY_IN_PROGRESS: "Permintaan yang sama sedang diproses",
  RATE_LIMITED: "Terlalu banyak permintaan, coba lagi nanti",
  INTERNAL_ERROR: "Terjadi kesalahan pada sistem",
  UPSTREAM_UNAVAILABLE: "Layanan sedang tidak tersedia, coba lagi nanti",
  INVALID_CREDENTIALS: "Nomor telepon/email atau kata sandi salah",
  ACCOUNT_LOCKED:
    "Akun terkunci sementara karena terlalu banyak percobaan masuk",
  ACCOUNT_DISABLED: "Akun tidak aktif",
  MFA_REQUIRED: "Kode verifikasi dua langkah wajib diisi",
  MFA_ENROLLMENT_REQUIRED: "Aktifkan verifikasi dua langkah terlebih dahulu",
  MFA_ALREADY_ENABLED: "Verifikasi dua langkah sudah aktif",
  INVALID_MFA_CODE: "Kode verifikasi dua langkah salah",
  PHONE_ALREADY_REGISTERED: "Nomor telepon sudah terdaftar",
  EMAIL_ALREADY_REGISTERED: "Email sudah terdaftar",
  INVALID_PHONE: "Nomor telepon tidak valid",
  WEAK_PASSWORD: "Kata sandi terlalu lemah",
  INVALID_REFRESH_TOKEN: "Sesi berakhir, silakan masuk kembali",
  INVITATION_INVALID: "Undangan tidak valid atau sudah kedaluwarsa",
  ROLE_GRANT_FORBIDDEN: "Anda tidak berwenang memberikan peran ini",
  HUB_NOT_FOUND: "Hub tidak ditemukan",
  HUB_CODE_TAKEN: "Kode hub sudah digunakan",
  REGISTRATION_NOT_FOUND: "Pendaftaran tidak ditemukan",
  REGISTRATION_ALREADY_EXISTS: "Data pendaftaran sudah dikirim",
  INVALID_STATUS_TRANSITION: "Status saat ini tidak memungkinkan tindakan ini",
  SELF_APPROVAL_FORBIDDEN:
    "Persetujuan tidak boleh dilakukan oleh pengaju yang sama",
  SCREENING_NOT_FOUND: "Skrining tidak ditemukan",
  HEALTH_INFO_REQUIRED: "Member belum mengisi informasi kesehatan awal",
  PACKAGE_NOT_FOUND: "Paket tidak ditemukan",
  PACKAGE_CODE_TAKEN: "Kode paket sudah digunakan",
  NOT_ELIGIBLE: "Hasil skrining belum menyatakan layak mengikuti program",
  AGREEMENT_OUTDATED: "Versi dokumen sudah berubah, muat ulang lalu baca kembali",
  AGREEMENT_INCOMPLETE: "Semua pernyataan pada dokumen wajib harus disetujui",
};

/** RFC 9457 problem details. */
export const Problem = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  code: ErrorCode,
  detail: z.string().optional(),
  traceId: z.string().optional(),
  errors: z
    .array(z.object({ path: z.string(), message: z.string() }))
    .optional()
    .describe("Field-level validation errors"),
  extra: z.record(z.string(), z.unknown()).optional(),
});
export type Problem = z.infer<typeof Problem>;
