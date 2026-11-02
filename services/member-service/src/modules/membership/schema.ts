import { tstz } from "@repo/service-kit";
import {
  date,
  index,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { id, timestamps } from "../../db/schema";
import { invoices } from "../invoices/schema";
import { billingPeriodEnum } from "../packages/schema";
import { profiles } from "../registration/schema";

/** Membership period opened automatically when the invoice is paid (SOP Registrasi langkah 10). */
export const memberships = pgTable(
  "periode_membership",
  {
    id: id(),
    profileId: uuid("profil_id")
      .notNull()
      .references(() => profiles.id),
    hubId: uuid("hub_id").notNull(),
    invoiceId: uuid("tagihan_id")
      .notNull()
      .references(() => invoices.id),
    packageId: uuid("paket_id").notNull(),
    packageName: text("nama_paket").notNull(),
    period: billingPeriodEnum("periode").notNull(),
    startDate: date("mulai", { mode: "string" }).notNull(),
    endDate: date("berakhir", { mode: "string" }).notNull(),
    coachUserId: uuid("coach_user_id"),
    coachName: text("coach_nama"),
    onboardingCompletedAt: tstz("onboarding_selesai_pada"),
    onboardingVersion: text("versi_onboarding"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("periode_membership_tagihan_uq").on(t.invoiceId),
    index("periode_membership_profil_idx").on(t.profileId, t.startDate),
  ],
);
