import type { NotificationTarget } from "@repo/contracts";
import { tstz } from "@repo/service-kit";
import { id } from "../../db/schema";
import {
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const notificationTypeEnum = pgEnum("jenis_notifikasi", [
  "ORDER_PROGRAM",
  "PROGRAM_SIAP_DITINJAU",
  "PROGRAM_DITOLAK",
  "PROGRAM_DISETUJUI",
  "PERLU_JADWAL_PELAKSANAAN",
  "PROGRAM_BERJALAN",
  "SESI_KOMUNITAS",
  "SESI_KOMUNITAS_DIUBAH",
]);

/** In-app inbox; push messages mirror it without any health content. */
export const notifications = pgTable(
  "notifikasi",
  {
    id: id(),
    sourceEventId: uuid("id_event_sumber").notNull(),
    userId: uuid("user_id").notNull(),
    hubId: uuid("hub_id"),
    type: notificationTypeEnum("jenis").notNull(),
    title: text("judul").notNull(),
    body: text("isi").notNull(),
    target: jsonb("tautan").$type<NotificationTarget>(),
    readAt: tstz("dibaca_pada"),
    createdAt: tstz("dibuat_pada").notNull().defaultNow(),
  },
  (t) => [
    index("notifikasi_user_idx").on(t.userId, t.createdAt),
    uniqueIndex("notifikasi_event_user_uq").on(t.sourceEventId, t.userId),
  ],
);

export const pushDevices = pgTable(
  "perangkat_push",
  {
    id: id(),
    userId: uuid("user_id").notNull(),
    token: text("token").notNull(),
    platform: text("platform").notNull(),
    createdAt: tstz("dibuat_pada").notNull().defaultNow(),
    updatedAt: tstz("diperbarui_pada")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("perangkat_push_token_uq").on(t.token),
    index("perangkat_push_user_idx").on(t.userId),
  ],
);
