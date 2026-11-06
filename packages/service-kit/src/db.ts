import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import {
  bigserial,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import pg from "pg";
import { v7 as uuidv7 } from "uuid";

export { uuidv7 };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = NodePgDatabase<any>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;

export const tstz = (name: string) =>
  timestamp(name, { withTimezone: true, mode: "date" });

/** UUIDv7 primary key, so rows sort by creation time. */
export const id = () =>
  uuid("id")
    .primaryKey()
    .$defaultFn(() => uuidv7());

/**
 * Standard columns for domain tables (docs/architecture/glossary.md):
 * code names in English, column names in Bahasa Indonesia.
 */
export const baseColumns = () => ({
  id: id(),
  createdAt: tstz("dibuat_pada").notNull().defaultNow(),
  updatedAt: tstz("diperbarui_pada")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  createdBy: uuid("dibuat_oleh"),
  updatedBy: uuid("diperbarui_oleh"),
  version: integer("versi").notNull().default(1),
});

export const outbox = pgTable(
  "outbox",
  {
    id: uuid("id").primaryKey(),
    seq: bigserial("seq", { mode: "number" }).notNull(),
    type: text("type").notNull(),
    aggregateId: text("aggregate_id").notNull(),
    envelope: jsonb("envelope").notNull(),
    createdAt: tstz("created_at").notNull().defaultNow(),
    publishedAt: tstz("published_at"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
  },
  (t) => [
    index("outbox_unpublished_idx")
      .on(t.seq)
      .where(sql`${t.publishedAt} is null`),
  ],
);

export const processedEvents = pgTable("processed_events", {
  eventId: uuid("event_id").primaryKey(),
  type: text("type").notNull(),
  processedAt: tstz("processed_at").notNull().defaultNow(),
});

export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    key: text("key").notNull(),
    scope: text("scope").notNull(),
    route: text("route").notNull(),
    requestHash: text("request_hash").notNull(),
    statusCode: integer("status_code"),
    responseBody: text("response_body"),
    responseHeaders: jsonb("response_headers").$type<Record<string, string>>(),
    createdAt: tstz("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.key, t.scope, t.route] })],
);

/** Append-only audit log (X-R03). Domain table, so Indonesian column names. */
export const auditLog = pgTable(
  "log_audit",
  {
    id: uuid("id").primaryKey(),
    occurredAt: tstz("terjadi_pada").notNull().defaultNow(),
    source: text("sumber").notNull(),
    actorUserId: uuid("aktor_user_id"),
    actorRole: text("aktor_peran"),
    hubId: uuid("hub_id"),
    action: text("aksi").notNull(),
    entity: text("entitas").notNull(),
    entityId: text("entitas_id").notNull(),
    before: jsonb("sebelum"),
    after: jsonb("sesudah"),
    reason: text("alasan"),
    requestId: text("request_id"),
  },
  (t) => [
    index("log_audit_entitas_idx").on(t.entity, t.entityId),
    index("log_audit_waktu_idx").on(t.occurredAt),
  ],
);

export const infraTables = {
  outbox,
  processedEvents,
  idempotencyKeys,
  auditLog,
};

export interface DbHandle {
  db: Db;
  pool: pg.Pool;
  close: () => Promise<void>;
}

export const createDb = (
  url: string,
  opts: { max?: number } = {},
): DbHandle => {
  const pool = new pg.Pool({ connectionString: url, max: opts.max ?? 5 });
  const db = drizzle(pool);
  return { db, pool, close: () => pool.end() };
};

export const runMigrations = async (db: Db, migrationsFolder: string) => {
  await migrate(db, { migrationsFolder });
};

/** Postgres unique-violation check (SQLSTATE 23505), optionally for a specific constraint. */
export const isUniqueViolation = (
  err: unknown,
  constraint?: string,
): boolean => {
  const e = (err as { cause?: unknown })?.cause ?? err;
  const pgErr = e as { code?: string; constraint?: string };
  return (
    pgErr?.code === "23505" && (!constraint || pgErr.constraint === constraint)
  );
};
