import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { baseColumns, tstz } from "@repo/service-kit";

export {
  auditLog,
  idempotencyKeys,
  outbox,
  processedEvents,
} from "@repo/service-kit";

export const registrationStatusEnum = pgEnum("status_registrasi", [
  "BELUM_LENGKAP",
  "MENUNGGU_REVIEW",
  "PERLU_PERBAIKAN",
  "TERVERIFIKASI",
  "DITOLAK",
]);
export const sexEnum = pgEnum("jenis_kelamin", ["LAKI_LAKI", "PEREMPUAN"]);
export const identityTypeEnum = pgEnum("jenis_identitas", [
  "KTP",
  "PASPOR",
  "KITAS",
  "LAINNYA",
]);
export const reviewResultEnum = pgEnum("hasil_review", [
  "DISETUJUI",
  "PERLU_PERBAIKAN",
  "DITOLAK",
]);
export const consentTypeEnum = pgEnum("jenis_persetujuan", [
  "PRIVASI",
  "KOMUNIKASI",
  "FOTO",
  "HAK_KEWAJIBAN",
  "PROGRAM",
]);
export const consentDecisionEnum = pgEnum("keputusan_persetujuan", [
  "SETUJU",
  "TIDAK_SETUJU",
]);
export const consentSignerEnum = pgEnum("penandatangan", ["MEMBER", "WALI"]);
export const consentMethodEnum = pgEnum("metode_persetujuan", [
  "DIGITAL",
  "KERTAS",
  "LISAN_TERCATAT",
]);
export const documentTypeEnum = pgEnum("jenis_dokumen", [
  "IDENTITAS",
  "LAINNYA",
]);
export const contactChannelEnum = pgEnum("kanal_kontak", [
  "TELEPON",
  "WHATSAPP",
  "TATAP_MUKA",
  "EMAIL",
  "LAINNYA",
]);
export const gapSideEnum = pgEnum("pihak", ["MEMBER", "ADMIN"]);
export const gapStatusEnum = pgEnum("status_kekurangan", [
  "TERBUKA",
  "SELESAI",
  "DIBATALKAN",
]);
export const duplicateMatchEnum = pgEnum("jenis_kecocokan", [
  "IDENTITAS",
  "TELEPON",
  "EMAIL",
  "NAMA_TANGGAL_LAHIR",
]);
export const duplicateStatusEnum = pgEnum("status_duplikat", [
  "PERLU_REVIEW",
  "BUKAN_DUPLIKAT",
  "GUNAKAN_PROFIL_LAMA",
]);
export const correctionStatusEnum = pgEnum("status_koreksi", [
  "DIAJUKAN",
  "DISETUJUI",
  "DITOLAK",
]);

/** Projection of identity-service hubs (hub.created/updated.v1 + startup backfill). */
export const hubRefs = pgTable("hub_ref", {
  hubId: uuid("hub_id").primaryKey(),
  code: text("kode").notNull(),
  name: text("nama").notNull(),
  timezone: text("zona_waktu").notNull(),
  status: text("status").notNull(),
  updatedAt: tstz("diperbarui_pada").notNull().defaultNow(),
});

/** Single person record across hubs and programs (M2-R01). */
export const profiles = pgTable(
  "profil_member",
  {
    ...baseColumns(),
    userId: uuid("user_id"),
    memberNumber: text("nomor_member"),
    status: registrationStatusEnum("status_registrasi")
      .notNull()
      .default("BELUM_LENGKAP"),
    hubId: uuid("hub_registrasi_id"),
    fullName: text("nama_lengkap"),
    nickname: text("nama_panggilan"),
    normalizedName: text("nama_normal"),
    birthDate: date("tanggal_lahir", { mode: "string" }),
    sex: sexEnum("jenis_kelamin"),
    phone: text("telepon"),
    phoneVerifiedAt: tstz("telepon_terverifikasi_pada"),
    phoneVerifiedBy: uuid("telepon_diverifikasi_oleh"),
    email: text("email"),
    address: text("alamat"),
    city: text("kota"),
    province: text("provinsi"),
    postalCode: text("kode_pos"),
    identityType: identityTypeEnum("jenis_identitas"),
    identityNumberEnc: text("nomor_identitas_enc"),
    identityNumberHmac: text("nomor_identitas_hmac"),
    identityLast4: text("nomor_identitas_akhir"),
    identityCheckedAt: tstz("identitas_diperiksa_pada"),
    identityCheckedBy: uuid("identitas_diperiksa_oleh"),
    teachBackAt: tstz("teach_back_pada"),
    teachBackBy: uuid("teach_back_oleh"),
    interestedPackage: text("paket_diminati"),
    referralSource: text("sumber_referral"),
    referrerName: text("nama_referrer"),
    submittedAt: tstz("diajukan_pada"),
    reviewDueAt: tstz("tenggat_review"),
    reviewerId: uuid("reviewer_id"),
    reviewRound: integer("putaran_review").notNull().default(0),
    fixNotes: jsonb("catatan_perbaikan").$type<Record<string, string>>(),
    fixRequestedAt: tstz("perbaikan_diminta_pada"),
    verifiedAt: tstz("terverifikasi_pada"),
    verifiedBy: uuid("diverifikasi_oleh"),
    archivedAt: tstz("diarsipkan_pada"),
    archiveReason: text("alasan_arsip"),
    mergedIntoProfileId: uuid("digabung_ke_profil_id"),
  },
  (t) => [
    uniqueIndex("profil_member_user_uq")
      .on(t.userId)
      .where(sql`${t.userId} is not null`),
    uniqueIndex("profil_member_nomor_uq")
      .on(t.memberNumber)
      .where(sql`${t.memberNumber} is not null`),
    index("profil_member_identitas_idx").on(t.identityNumberHmac),
    index("profil_member_telepon_idx").on(t.phone),
    index("profil_member_email_idx").on(t.email),
    index("profil_member_nama_tgl_idx").on(t.birthDate),
    index("profil_member_status_idx").on(t.status, t.hubId),
  ],
);

export const reviews = pgTable(
  "review_registrasi",
  {
    ...baseColumns(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    round: integer("putaran").notNull(),
    result: reviewResultEnum("hasil"),
    notes: jsonb("catatan_per_bagian").$type<Record<string, string>>(),
    reason: text("alasan"),
    reviewerId: uuid("reviewer_id"),
    startedAt: tstz("mulai_review_pada"),
    finishedAt: tstz("selesai_review_pada"),
  },
  (t) => [uniqueIndex("review_registrasi_putaran_uq").on(t.profileId, t.round)],
);

export const contactLogs = pgTable("log_kontak", {
  ...baseColumns(),
  profileId: uuid("profil_id")
    .notNull()
    .references(() => profiles.id),
  channel: contactChannelEnum("kanal").notNull(),
  outcome: text("hasil").notNull(),
  notes: text("catatan"),
  contactVerified: boolean("kontak_terverifikasi").notNull().default(false),
  performedAt: tstz("dilakukan_pada").notNull().defaultNow(),
  performedBy: uuid("dilakukan_oleh"),
});

export const emergencyContacts = pgTable("kontak_darurat", {
  ...baseColumns(),
  profileId: uuid("profil_id")
    .notNull()
    .references(() => profiles.id),
  name: text("nama").notNull(),
  relationship: text("hubungan").notNull(),
  phone: text("telepon").notNull(),
  sharedContactReason: text("alasan_kontak_bersama"),
  verifiedAt: tstz("terverifikasi_pada"),
  verifiedBy: uuid("diverifikasi_oleh"),
  deletedAt: tstz("dihapus_pada"),
});

export const communityOrigins = pgTable("asal_komunitas", {
  ...baseColumns(),
  profileId: uuid("profil_id")
    .notNull()
    .unique("asal_komunitas_profil_uq")
    .references(() => profiles.id),
  communityOrInstitution: text("komunitas_instansi"),
  coordinator: text("koordinator"),
  otherCommunities: text("keanggotaan_komunitas_lain"),
});

export const communicationPreferences = pgTable("preferensi_komunikasi", {
  ...baseColumns(),
  profileId: uuid("profil_id")
    .notNull()
    .unique("preferensi_komunikasi_profil_uq")
    .references(() => profiles.id),
  preferredChannel: text("kanal_utama"),
  preferredContactTime: text("waktu_dihubungi"),
  language: text("bahasa"),
  accessibilityNeeds: text("kebutuhan_aksesibilitas"),
});

/** Versioned consent texts (X-R05). Immutable once used. */
export const consentTexts = pgTable(
  "teks_persetujuan",
  {
    ...baseColumns(),
    type: consentTypeEnum("jenis").notNull(),
    textVersion: integer("versi_teks").notNull(),
    title: text("judul").notNull(),
    body: text("isi").notNull(),
    mandatory: boolean("wajib").notNull(),
    effectiveFrom: tstz("berlaku_mulai").notNull(),
    effectiveTo: tstz("berlaku_sampai"),
    draft: boolean("draf").notNull().default(false),
    approvedBy: uuid("disahkan_oleh"),
  },
  (t) => [uniqueIndex("teks_persetujuan_versi_uq").on(t.type, t.textVersion)],
);

/** Consent decisions; append-only (a new decision is a new row). */
export const consents = pgTable(
  "persetujuan",
  {
    ...baseColumns(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    consentTextId: uuid("teks_persetujuan_id")
      .notNull()
      .references(() => consentTexts.id),
    decision: consentDecisionEnum("keputusan").notNull(),
    signer: consentSignerEnum("penandatangan").notNull().default("MEMBER"),
    signerName: text("nama_penandatangan"),
    method: consentMethodEnum("metode").notNull().default("DIGITAL"),
    deviceInfo: text("info_perangkat"),
    teachBackConfirmed: boolean("teach_back_dikonfirmasi")
      .notNull()
      .default(false),
    teachBackBy: uuid("teach_back_oleh"),
    decidedAt: tstz("diputuskan_pada").notNull().defaultNow(),
    withdrawnAt: tstz("dicabut_pada"),
    withdrawReason: text("alasan_pencabutan"),
  },
  (t) => [index("persetujuan_profil_idx").on(t.profileId)],
);

export const documents = pgTable("dokumen_member", {
  ...baseColumns(),
  profileId: uuid("profil_id")
    .notNull()
    .references(() => profiles.id),
  type: documentTypeEnum("jenis").notNull(),
  objectKey: text("object_key").notNull(),
  fileName: text("nama_file").notNull(),
  contentType: text("tipe_mime").notNull(),
  sizeBytes: integer("ukuran_byte").notNull(),
  uploadedAt: tstz("diunggah_pada"),
  uploadedBy: uuid("diunggah_oleh"),
  deletedAt: tstz("dihapus_pada"),
});

/** Versioned requirement set (X-R05). */
export const ruleSets = pgTable("aturan_registrasi", {
  ...baseColumns(),
  ruleVersion: integer("versi_aturan")
    .notNull()
    .unique("aturan_registrasi_versi_uq"),
  requirements: jsonb("syarat")
    .$type<{ code: string; side: "MEMBER" | "ADMIN"; description: string }[]>()
    .notNull(),
  effectiveFrom: tstz("berlaku_mulai").notNull(),
  draft: boolean("draf").notNull().default(false),
  approvedBy: uuid("disahkan_oleh"),
});

/** Missing requirements with PIC and due date (M2-R02). */
export const gaps = pgTable(
  "kekurangan_registrasi",
  {
    ...baseColumns(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    ruleVersion: integer("versi_aturan").notNull(),
    code: text("kode_syarat").notNull(),
    side: gapSideEnum("pihak").notNull(),
    description: text("deskripsi").notNull(),
    picUserId: uuid("pic_user_id"),
    dueAt: tstz("tenggat"),
    status: gapStatusEnum("status").notNull().default("TERBUKA"),
    resolvedAt: tstz("diselesaikan_pada"),
  },
  (t) => [
    uniqueIndex("kekurangan_terbuka_uq")
      .on(t.profileId, t.code)
      .where(sql`${t.status} = 'TERBUKA'`),
  ],
);

export const duplicateCandidates = pgTable(
  "kandidat_duplikat",
  {
    ...baseColumns(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    matchedProfileId: uuid("profil_cocok_id")
      .notNull()
      .references(() => profiles.id),
    matchType: duplicateMatchEnum("jenis_kecocokan").notNull(),
    score: real("skor").notNull(),
    status: duplicateStatusEnum("status").notNull().default("PERLU_REVIEW"),
    reason: text("alasan"),
    decidedBy: uuid("diputuskan_oleh"),
    decidedAt: tstz("diputuskan_pada"),
  },
  (t) => [
    uniqueIndex("kandidat_duplikat_pasangan_uq").on(
      t.profileId,
      t.matchedProfileId,
      t.matchType,
    ),
  ],
);

export const corrections = pgTable("permintaan_koreksi", {
  ...baseColumns(),
  profileId: uuid("profil_id")
    .notNull()
    .references(() => profiles.id),
  section: text("bagian").notNull(),
  currentValue: jsonb("nilai_lama").$type<Record<string, unknown>>(),
  proposedValue: jsonb("nilai_diusulkan")
    .$type<Record<string, unknown>>()
    .notNull(),
  reason: text("alasan").notNull(),
  status: correctionStatusEnum("status").notNull().default("DIAJUKAN"),
  decidedBy: uuid("ditinjau_oleh"),
  decidedAt: tstz("ditinjau_pada"),
  decisionNotes: text("catatan_tinjauan"),
});

/** Per-hub, per-month Member ID counter; incremented atomically in the approve transaction. */
export const memberNumberSequences = pgTable(
  "urutan_nomor_member",
  {
    hubCode: text("kode_hub").notNull(),
    period: text("periode").notNull(),
    lastValue: integer("nilai_terakhir").notNull(),
  },
  (t) => [primaryKey({ columns: [t.hubCode, t.period] })],
);
