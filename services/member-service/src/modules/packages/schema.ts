import { id } from "@repo/service-kit";
import {
  boolean,
  integer,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { timestamps } from "../../db/schema";

export const billingPeriodEnum = pgEnum("periode_tagihan", [
  "BULANAN",
  "TAHUNAN",
]);

/** Package catalogue for every hub (SOP Registrasi langkah 6); managed by SUPER_ADMIN_IT only. */
export const packages = pgTable(
  "paket",
  {
    id: id(),
    code: text("kode").notNull(),
    name: text("nama").notNull(),
    description: text("deskripsi").notNull().default(""),
    duration: text("durasi").notNull(),
    schedule: text("jadwal").notNull().default(""),
    benefits: text("manfaat").array().notNull(),
    included: text("termasuk").array().notNull(),
    excluded: text("tidak_termasuk").array().notNull(),
    active: boolean("aktif").notNull().default(true),
    sortOrder: integer("urutan").notNull().default(0),
    ...timestamps(),
  },
  (t) => [uniqueIndex("paket_kode_uq").on(t.code)],
);

/** One price per billing period; amounts in whole rupiah. */
export const packagePrices = pgTable(
  "harga_paket",
  {
    id: id(),
    packageId: uuid("paket_id")
      .notNull()
      .references(() => packages.id, { onDelete: "cascade" }),
    period: billingPeriodEnum("periode").notNull(),
    price: integer("harga").notNull(),
    discountPercent: integer("diskon_persen").notNull().default(0),
    ...timestamps(),
  },
  (t) => [uniqueIndex("harga_paket_periode_uq").on(t.packageId, t.period)],
);
