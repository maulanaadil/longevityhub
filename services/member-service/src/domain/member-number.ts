import { like, max, sql } from "drizzle-orm";
import { yymm, type DbOrTx } from "@repo/service-kit";
import { profiles } from "../db/schema";

/** Proposed format (P1-D06): `LH-{KODEHUB}-{YYMM}-{SEQ5}`, e.g. LH-JKT01-2610-00042. */
export const formatMemberNumber = (
  hubCode: string,
  period: string,
  seq: number,
) => `LH-${hubCode}-${period}-${String(seq).padStart(5, "0")}`;

export const nextMemberNumber = async (
  tx: DbOrTx,
  hubCode: string,
  timezone: string,
  at = new Date(),
) => {
  const period = yymm(at, timezone);
  const prefix = formatMemberNumber(hubCode, period, 0).slice(0, -5);
  // Serialises verifications of the same hub-month until commit, so a number is never issued twice.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${prefix}))`);
  const [row] = await tx
    .select({ last: max(profiles.memberNumber) })
    .from(profiles)
    .where(like(profiles.memberNumber, `${prefix}%`));
  const lastSeq = row?.last ? Number(row.last.slice(prefix.length)) : 0;
  return formatMemberNumber(hubCode, period, lastSeq + 1);
};
