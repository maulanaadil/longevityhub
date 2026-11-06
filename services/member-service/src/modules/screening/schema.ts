import type { RedFlag } from "@repo/contracts";
import { tstz, id } from "@repo/service-kit";
import {
  index,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { timestamps } from "../../db/schema";
import { profiles } from "../registration/schema";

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

/** First screening, opened when the member is verified (SLA ≤ 2 hari kerja): member health info + Form Hasil Skrining by the doctor. */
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
    anamnesisComplaintsGoals: text("anamnesis_keluhan_tujuan"),
    anamnesisRelevantHistory: text("anamnesis_riwayat_relevan"),
    anamnesisMedicationsAllergies: text("anamnesis_obat_suplemen_alergi"),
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
