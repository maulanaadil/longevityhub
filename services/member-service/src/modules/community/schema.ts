import { tstz } from "@repo/service-kit";
import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { id, timestamps } from "../../db/schema";
import { profiles } from "../registration/schema";
import { scheduleStatusEnum } from "../schedules/schema";

export const attendanceEnum = pgEnum("kehadiran", [
  "HADIR",
  "TIDAK_HADIR",
  "IZIN",
]);

/** Photo shown to members on a sesi komunitas; the object key is set by the server, never by the client. */
export const communityImages = pgTable("gambar_acara_komunitas", {
  id: id(),
  hubId: uuid("hub_id").notNull(),
  objectKey: text("object_key").notNull(),
  contentType: text("tipe_mime").notNull(),
  sizeBytes: integer("ukuran_byte").notNull(),
  uploadedAt: tstz("diunggah_pada"),
  createdBy: uuid("dibuat_oleh").notNull(),
  ...timestamps(),
});

/** Weekly sesi komunitas at the hub (2 jam: 1 jam edukasi, 1 jam latihan bersama), created by Admin Hub. */
export const communityEvents = pgTable(
  "acara_komunitas",
  {
    id: id(),
    hubId: uuid("hub_id").notNull(),
    seriesId: uuid("seri_id").notNull(),
    startsAt: tstz("mulai").notNull(),
    durationMinutes: integer("durasi_menit").notNull(),
    location: text("lokasi").notNull(),
    educationTopic: text("topik_edukasi").notNull(),
    exerciseFocus: text("latihan_bersama").notNull(),
    notes: text("catatan"),
    imageId: uuid("gambar_id").references(() => communityImages.id),
    status: scheduleStatusEnum("status").notNull().default("TERJADWAL"),
    createdBy: uuid("dibuat_oleh").notNull(),
    ...timestamps(),
  },
  (t) => [
    index("acara_komunitas_hub_idx").on(t.hubId, t.startsAt),
    index("acara_komunitas_seri_idx").on(t.seriesId, t.startsAt),
  ],
);

export const communityParticipants = pgTable(
  "peserta_acara",
  {
    id: id(),
    eventId: uuid("acara_id")
      .notNull()
      .references(() => communityEvents.id),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    assignedBy: uuid("ditugaskan_oleh").notNull(),
    assignedAt: tstz("ditugaskan_pada").notNull().defaultNow(),
    attendance: attendanceEnum("kehadiran"),
    attendanceRecordedBy: uuid("kehadiran_dicatat_oleh"),
    attendanceRecordedAt: tstz("kehadiran_dicatat_pada"),
  },
  (t) => [
    uniqueIndex("peserta_acara_uq").on(t.eventId, t.profileId),
    index("peserta_acara_profil_idx").on(t.profileId),
  ],
);
