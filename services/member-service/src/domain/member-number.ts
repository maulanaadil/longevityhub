import { sql } from "drizzle-orm";
import { yymm, type DbOrTx } from "@repo/service-kit";
import { memberNumberSequences } from "../db/schema";

/** Proposed format (P1-D06): `LH-{KODEHUB}-{YYMM}-{SEQ5}`, e.g. LH-JKT01-2610-00042. */
export const formatMemberNumber = (
  hubCode: string,
  period: string,
  seq: number,
) => `LH-${hubCode}-${period}-${String(seq).padStart(5, "0")}`;

/**
 * Atomically takes the next sequence value for (hub, month) — safe under concurrent approvals
 * because the upsert row-locks the counter until the transaction ends. Numbers are never reused.
 */
export const nextMemberNumber = async (
  tx: DbOrTx,
  hubCode: string,
  timezone: string,
  at = new Date(),
) => {
  const period = yymm(at, timezone);
  const [row] = await tx
    .insert(memberNumberSequences)
    .values({ hubCode, period, lastValue: 1 })
    .onConflictDoUpdate({
      target: [memberNumberSequences.hubCode, memberNumberSequences.period],
      set: { lastValue: sql`${memberNumberSequences.lastValue} + 1` },
    })
    .returning({ lastValue: memberNumberSequences.lastValue });
  return formatMemberNumber(hubCode, period, row!.lastValue);
};
