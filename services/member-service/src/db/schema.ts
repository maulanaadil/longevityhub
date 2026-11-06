import { tstz, uuidv7 } from "@repo/service-kit";
import { pgTable, text, uuid } from "drizzle-orm/pg-core";

export { auditLog, outbox } from "@repo/service-kit";

/** Copy of identity-service hubs, loaded at startup and refreshed when an unknown hub is requested. */
export const hubRefs = pgTable("hub_ref", {
  hubId: uuid("hub_id").primaryKey(),
  code: text("kode").notNull(),
  name: text("nama").notNull(),
  timezone: text("zona_waktu").notNull(),
  status: text("status").notNull(),
  updatedAt: tstz("diperbarui_pada").notNull().defaultNow(),
});

export const id = () =>
  uuid("id")
    .primaryKey()
    .$defaultFn(() => uuidv7());

export const timestamps = () => ({
  createdAt: tstz("dibuat_pada").notNull().defaultNow(),
  updatedAt: tstz("diperbarui_pada")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
