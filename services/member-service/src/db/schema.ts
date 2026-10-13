import { sql } from "drizzle-orm";
import {
  date,
  index,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { RedFlag } from "@repo/contracts";
import { tstz, uuidv7 } from "@repo/service-kit";

export { auditLog } from "@repo/service-kit";

export const registrationStatusEnum = pgEnum("status_registrasi", [
  "MENUNGGU_VERIFIKASI",
  "TERVERIFIKASI",
  "DITOLAK",
]);
export const sexEnum = pgEnum("jenis_kelamin", ["LAKI_LAKI", "PEREMPUAN"]);
export const screeningStatusEnum = pgEnum("status_skrining", [
  "MENUNGGU_SKRINING",
  "SELESAI",
]);
export const healthStatusEnum = pgEnum("status_kesehatan", [
  "HIJAU",
  "KUNING",
  "MERAH",
]);
export const screeningDirectiveEnum = pgEnum("arahan_skrining", [
  "LANJUT_ASESMEN",
  "LANJUT_DENGAN_MONITORING",
  "TUNDA",
  "RUJUK",
  "TINDAK_LANJUT",
]);

/** Copy of identity-service hubs, loaded at startup and refreshed when an unknown hub is requested. */
export const hubRefs = pgTable("hub_ref", {
  hubId: uuid("hub_id").primaryKey(),
  code: text("kode").notNull(),
  name: text("nama").notNull(),
  timezone: text("zona_waktu").notNull(),
  status: text("status").notNull(),
  updatedAt: tstz("diperbarui_pada").notNull().defaultNow(),
});

const id = () =>
  uuid("id")
    .primaryKey()
    .$defaultFn(() => uuidv7());
const timestamps = () => ({
  createdAt: tstz("dibuat_pada").notNull().defaultNow(),
  updatedAt: tstz("diperbarui_pada")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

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
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("profil_member_user_uq").on(t.userId),
    uniqueIndex("profil_member_nomor_uq")
      .on(t.memberNumber)
      .where(sql`${t.memberNumber} is not null`),
    index("profil_member_status_idx").on(t.status, t.hubId),
  ],
);

/** First screening, opened when the member is verified (SLA ≤ 2 hari kerja): member health info + Form Hasil Skrining. */
export const screenings = pgTable(
  "skrining_awal",
  {
    id: id(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    hubId: uuid("hub_id").notNull(),
    status: screeningStatusEnum("status")
      .notNull()
      .default("MENUNGGU_SKRINING"),
    dueAt: tstz("tenggat").notNull(),
    complaintsGoals: text("keluhan_tujuan"),
    medicalHistory: text("riwayat_kesehatan"),
    medicationsAllergies: text("obat_suplemen_alergi"),
    activityLimitations: text("keterbatasan_aktivitas"),
    redFlags: text("tanda_bahaya").array().$type<RedFlag[]>(),
    healthInfoSubmittedAt: tstz("diisi_member_pada"),
    examination: text("pemeriksaan_hasil"),
    clinicalAssessment: text("pertimbangan_klinis"),
    healthStatus: healthStatusEnum("status_kesehatan"),
    directive: screeningDirectiveEnum("arahan"),
    directiveNotes: text("catatan_arahan"),
    location: text("lokasi"),
    doctorId: uuid("dokter_id"),
    decidedAt: tstz("diputuskan_pada"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("skrining_awal_profil_uq").on(t.profileId),
    index("skrining_awal_status_idx").on(t.status, t.hubId, t.dueAt),
  ],
);
