import { like, max, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { DbOrTx } from "@repo/service-kit";

/**
 * Next `{prefix}{SEQ5}` value. The advisory lock serialises writers of the same prefix until commit,
 * so concurrent transactions never issue the same number.
 */
export const nextNumber = async (
  tx: DbOrTx,
  prefix: string,
  table: PgTable,
  column: PgColumn,
) => {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${prefix}))`);
  const [row] = await tx
    .select({ last: max(column) })
    .from(table)
    .where(like(column, `${prefix}%`));
  const last = row?.last ? Number(String(row.last).slice(prefix.length)) : 0;
  return `${prefix}${String(last + 1).padStart(5, "0")}`;
};
