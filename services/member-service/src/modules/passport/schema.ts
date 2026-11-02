import { tstz } from "@repo/service-kit";
import {
  date,
  integer,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { id } from "../../db/schema";
import { memberships } from "../membership/schema";
import { profiles } from "../registration/schema";

export const baselineDomainEnum = pgEnum("domain_baseline", [
  "INDEKS_TUBUH",
  "AKTIVITAS_HARIAN",
  "EXERCISE_KEMAMPUAN_FISIK",
  "TIDUR",
  "POLA_MAKAN",
  "NUTRISI_KHUSUS",
  "STATUS_PSIKOLOGIS",
  "SOCIAL_ENGAGEMENT",
]);

export const baselineDataStatusEnum = pgEnum("status_data_baseline", [
  "TERSEDIA",
  "BELUM_DIUKUR",
  "TIDAK_BERLAKU",
]);

export const passports = pgTable(
  "paspor_sehat",
  {
    id: id(),
    passportNumber: text("nomor_paspor").notNull(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    membershipId: uuid("membership_id")
      .notNull()
      .references(() => memberships.id),
    issuedAt: tstz("diterbitkan_pada").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("paspor_sehat_nomor_uq").on(t.passportNumber),
    uniqueIndex("paspor_sehat_membership_uq").on(t.membershipId),
  ],
);

/** Append-only: every change to a domain is a new version; validation applies to that version only (SRS M1-R02). */
export const baselineEntries = pgTable(
  "baseline_paspor",
  {
    id: id(),
    passportId: uuid("paspor_id")
      .notNull()
      .references(() => passports.id),
    domain: baselineDomainEnum("domain").notNull(),
    version: integer("versi").notNull(),
    status: baselineDataStatusEnum("status_data").notNull(),
    finding: text("temuan"),
    measuredOn: date("tanggal_ukur", { mode: "string" }),
    source: text("sumber"),
    reason: text("alasan"),
    changeReason: text("alasan_perubahan"),
    recordedBy: uuid("diisi_oleh").notNull(),
    recordedByName: text("diisi_oleh_nama").notNull(),
    validatedBy: uuid("divalidasi_oleh"),
    validatedByName: text("divalidasi_oleh_nama"),
    validatedAt: tstz("divalidasi_pada"),
    createdAt: tstz("dibuat_pada").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("baseline_paspor_versi_uq").on(
      t.passportId,
      t.domain,
      t.version,
    ),
  ],
);
