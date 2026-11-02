import { baseColumns } from "@repo/service-kit";
import { pgEnum, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";

export const hubStatusEnum = pgEnum("status_hub", ["AKTIF", "NONAKTIF"]);

export const hubs = pgTable(
  "hub",
  {
    ...baseColumns(),
    code: text("kode").notNull(),
    name: text("nama").notNull(),
    address: text("alamat"),
    city: text("kota"),
    timezone: text("zona_waktu").notNull().default("Asia/Jakarta"),
    status: hubStatusEnum("status").notNull().default("AKTIF"),
  },
  (t) => [uniqueIndex("hub_kode_uq").on(t.code)],
);
