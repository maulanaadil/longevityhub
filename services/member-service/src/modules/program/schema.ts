import type {
  ProgramExercise,
  ProgramMealPattern,
  ProgramNutrition,
} from "@repo/contracts";
import { tstz, id } from "@repo/service-kit";
import {
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { timestamps } from "../../db/schema";
import { profiles } from "../registration/schema";

export const programStatusEnum = pgEnum("status_program", [
  "MENUNGGU_PROGRAM",
  "MENUNGGU_PERSETUJUAN",
  "PERLU_REVISI",
  "PILIH_COACH",
  "MENUNGGU_JADWAL",
  "BERJALAN",
]);

export const programDecisionEnum = pgEnum("keputusan_program", [
  "DISETUJUI",
  "DITOLAK",
]);

/** Order program: opened when the agreements are complete, built by the doctor, approved by the member, then scheduled. */
export const programs = pgTable(
  "program_member",
  {
    id: id(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    hubId: uuid("hub_id").notNull(),
    status: programStatusEnum("status").notNull().default("MENUNGGU_PROGRAM"),
    orderedAt: tstz("dipesan_pada").notNull().defaultNow(),
    coachUserId: uuid("coach_user_id"),
    coachName: text("coach_nama"),
    coachChosenAt: tstz("coach_dipilih_pada"),
    startDate: date("mulai", { mode: "string" }),
    endDate: date("berakhir", { mode: "string" }),
    scheduledBy: uuid("dijadwalkan_oleh"),
    scheduledAt: tstz("dijadwalkan_pada"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("program_member_profil_uq").on(t.profileId),
    index("program_member_status_idx").on(t.status, t.hubId),
  ],
);

/** Append-only: every program the doctor sends is a new version; the member's decision is recorded on it. */
export const programVersions = pgTable(
  "versi_program",
  {
    id: id(),
    programId: uuid("program_id")
      .notNull()
      .references(() => programs.id),
    version: integer("versi").notNull(),
    exercises: jsonb("latihan").$type<ProgramExercise[]>().notNull(),
    mealPattern: jsonb("pola_makan").$type<ProgramMealPattern>().notNull(),
    nutrition: jsonb("nutrisi_khusus").$type<ProgramNutrition[]>().notNull(),
    notes: text("catatan"),
    createdBy: uuid("dibuat_oleh").notNull(),
    createdByName: text("dibuat_oleh_nama").notNull(),
    createdAt: tstz("dibuat_pada").notNull().defaultNow(),
    decision: programDecisionEnum("keputusan_member"),
    rejectionReason: text("alasan_penolakan"),
    decidedAt: tstz("diputuskan_pada"),
  },
  (t) => [uniqueIndex("versi_program_uq").on(t.programId, t.version)],
);
