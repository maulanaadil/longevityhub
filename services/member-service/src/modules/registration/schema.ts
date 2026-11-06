import { tstz, id } from "@repo/service-kit";
import { sql } from "drizzle-orm";
import {
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { timestamps } from "../../db/schema";

export const registrationStatusEnum = pgEnum("status_registrasi", [
  "MENUNGGU_VERIFIKASI",
  "TERVERIFIKASI",
  "DITOLAK",
]);

export const sexEnum = pgEnum("jenis_kelamin", ["LAKI_LAKI", "PEREMPUAN"]);

export const documentTypeEnum = pgEnum("jenis_dokumen", [
  "KTP",
  "VIDEO_MOTIVASI",
  "DOKUMEN_KESEHATAN",
]);

export const communicationPreferenceEnum = pgEnum("preferensi_komunikasi", [
  "WHATSAPP",
  "TELEPON",
  "EMAIL",
]);

export const profiles = pgTable(
  "profil_member",
  {
    id: id(),
    userId: uuid("user_id").notNull(),
    hubId: uuid("hub_id").notNull(),
    status: registrationStatusEnum("status")
      .notNull()
      .default("MENUNGGU_VERIFIKASI"),
    memberNumber: text("nomor_member"),
    fullName: text("nama_lengkap").notNull(),
    birthDate: date("tanggal_lahir", { mode: "string" }).notNull(),
    sex: sexEnum("jenis_kelamin").notNull(),
    phone: text("telepon"),
    verifiedAt: tstz("diverifikasi_pada"),
    verifiedBy: uuid("diverifikasi_oleh"),
    rejectionReason: text("alasan_penolakan"),
    reappliedAt: tstz("diajukan_ulang_pada"),
    nik: text("nik"),
    motivationNote: text("catatan_motivasi"),
    address: text("alamat"),
    communicationPreference: communicationPreferenceEnum(
      "preferensi_komunikasi",
    ),
    emergencyContactName: text("kontak_darurat_nama"),
    emergencyContactRelationship: text("kontak_darurat_hubungan"),
    emergencyContactPhone: text("kontak_darurat_telepon"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("profil_member_user_uq").on(t.userId),
    uniqueIndex("profil_member_nomor_uq")
      .on(t.memberNumber)
      .where(sql`${t.memberNumber} is not null`),
    uniqueIndex("profil_member_nik_uq")
      .on(t.nik)
      .where(sql`${t.nik} is not null`),
    index("profil_member_status_idx").on(t.status, t.hubId),
  ],
);

/** KTP photo and motivation video; a row counts once its upload is confirmed and the latest per type is current. */
export const registrationDocuments = pgTable(
  "dokumen_pendaftaran",
  {
    id: id(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    type: documentTypeEnum("jenis").notNull(),
    objectKey: text("object_key").notNull(),
    fileName: text("nama_file").notNull(),
    contentType: text("tipe_mime").notNull(),
    sizeBytes: integer("ukuran_byte").notNull(),
    uploadedAt: tstz("diunggah_pada"),
    createdAt: tstz("dibuat_pada").notNull().defaultNow(),
  },
  (t) => [index("dokumen_pendaftaran_profil_idx").on(t.profileId, t.type)],
);
