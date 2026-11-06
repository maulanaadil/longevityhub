import type { EventEnvelope } from "@repo/contracts";
import {
  onOutboxCommitted,
  outbox,
  type Db,
  type Logger,
} from "@repo/service-kit";
import { asc, eq, isNull, lt, sql } from "drizzle-orm";
import type { EventTransport } from "./transport";

export interface OutboxPublisherOptions {
  db: Db;
  transport: EventTransport;
  topic: string;
  logger: Logger;
  batchSize?: number;
}

/**
 * Publishes unpublished outbox rows in commit order. Rows are locked with
 * `FOR UPDATE SKIP LOCKED`, so several instances can sweep concurrently.
 */
export const createOutboxPublisher = (opts: OutboxPublisherOptions) => {
  const batchSize = opts.batchSize ?? 50;
  let running: Promise<number> | null = null;
  let rerun = false;

  const publishBatch = async (): Promise<number> =>
    opts.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(outbox)
        .where(isNull(outbox.publishedAt))
        .orderBy(asc(outbox.seq))
        .limit(batchSize)
        .for("update", { skipLocked: true });
      let published = 0;
      for (const row of rows) {
        try {
          await opts.transport.publish(
            opts.topic,
            row.envelope as EventEnvelope,
          );
          await tx
            .update(outbox)
            .set({ publishedAt: new Date(), lastError: null })
            .where(eq(outbox.id, row.id));
          published++;
        } catch (err) {
          await tx
            .update(outbox)
            .set({
              attempts: sql`${outbox.attempts} + 1`,
              lastError: (err as Error).message,
            })
            .where(eq(outbox.id, row.id));
          opts.logger.warn(
            { err, eventId: row.id, type: row.type },
            "event publish failed",
          );
          break; // keep order: retry from this row next time
        }
      }
      return published;
    });

  /** Publishes until the outbox is drained or a publish fails. Returns the number published. */
  const publishPending = async (): Promise<number> => {
    if (running) {
      rerun = true;
      return running;
    }
    running = (async () => {
      let total = 0;
      do {
        rerun = false;
        let n: number;
        do {
          n = await publishBatch();
          total += n;
        } while (n === batchSize);
      } while (rerun);
      return total;
    })().finally(() => {
      running = null;
    });
    return running;
  };

  /** Publish right after each committed transaction (withTransaction). */
  const start = () =>
    onOutboxCommitted(() => {
      publishPending().catch((err) =>
        opts.logger.error({ err }, "outbox publish loop failed"),
      );
    });

  return { publishPending, start };
};

export type OutboxPublisher = ReturnType<typeof createOutboxPublisher>;

/** Deletes rows that were published before `before`; unpublished rows are never pruned. */
export const pruneOutbox = async (db: Db, before: Date) =>
  (
    await db
      .delete(outbox)
      .where(lt(outbox.publishedAt, before))
      .returning({ id: outbox.id })
  ).length;
