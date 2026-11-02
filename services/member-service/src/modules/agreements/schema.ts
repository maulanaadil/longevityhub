import { tstz } from "@repo/service-kit";
import {
  boolean,
  index,
  pgEnum,
  pgTable,
  text,
  uuid,
} from "drizzle-orm/pg-core";
import { id } from "../../db/schema";
import { profiles } from "../registration/schema";

export const agreementTypeEnum = pgEnum("jenis_persetujuan", [
  "HAK_KEWAJIBAN",
  "PRIVASI_DATA",
  "KEIKUTSERTAAN_PROGRAM",
  "KANAL_KOMUNITAS",
]);

/** Every acknowledgement/consent decision (SOP Registrasi langkah 7–8); append-only, the latest row per type counts. */
export const agreements = pgTable(
  "persetujuan_member",
  {
    id: id(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    type: agreementTypeEnum("jenis").notNull(),
    version: text("versi_dokumen").notNull(),
    accepted: boolean("disetujui").notNull(),
    items: text("butir_disetujui").array().notNull(),
    notes: text("catatan"),
    decidedAt: tstz("diputuskan_pada").notNull().defaultNow(),
  },
  (t) => [index("persetujuan_member_profil_idx").on(t.profileId, t.type)],
);
