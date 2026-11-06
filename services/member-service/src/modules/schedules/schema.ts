import { tstz, id } from "@repo/service-kit";
import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  uuid,
} from "drizzle-orm/pg-core";
import { timestamps } from "../../db/schema";
import { memberships } from "../membership/schema";
import { profiles } from "../registration/schema";

export const scheduleTypeEnum = pgEnum("jenis_jadwal", [
  "SKRINING",
  "BASELINE",
  "MONITORING_MINGGU_6",
  "MONITORING_MINGGU_12",
  "ONBOARDING",
  "KONSULTASI",
  "SESI_COACHING",
]);

export const scheduleStatusEnum = pgEnum("status_jadwal", [
  "TERJADWAL",
  "SELESAI",
  "DIBATALKAN",
]);

/** Appointments set by Admin Hub or Health Coach: the screening visit before membership, then baseline, week 6 and week 12. */
export const schedules = pgTable(
  "jadwal_member",
  {
    id: id(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    hubId: uuid("hub_id").notNull(),
    membershipId: uuid("membership_id").references(() => memberships.id),
    type: scheduleTypeEnum("jenis").notNull(),
    startsAt: tstz("mulai").notNull(),
    durationMinutes: integer("durasi_menit").notNull(),
    location: text("lokasi").notNull(),
    officerUserId: uuid("petugas_user_id").notNull(),
    officerName: text("petugas_nama").notNull(),
    notes: text("catatan"),
    status: scheduleStatusEnum("status").notNull().default("TERJADWAL"),
    createdBy: uuid("dibuat_oleh"),
    ...timestamps(),
  },
  (t) => [
    index("jadwal_member_hub_idx").on(t.hubId, t.status, t.startsAt),
    index("jadwal_member_profil_idx").on(t.profileId),
  ],
);
