import { and, desc, eq } from "drizzle-orm";
import {
  BaselineDomain,
  type BaselineEntryView,
  type BaselineView,
  type RecordBaselineRequest,
} from "@repo/contracts";
import {
  AppError,
  forbidden,
  localDate,
  withTransaction,
  type ActionContext,
  type DbOrTx,
  type Principal,
} from "@repo/service-kit";
import { baselineEntries, passports } from "./schema";
import { memberships } from "../membership/schema";
import { profiles } from "../registration/schema";
import {
  assertSameHub,
  getHub,
  recordAudit,
  staffName,
  type MemberDeps,
} from "../../shared/data";

type EntryRow = typeof baselineEntries.$inferSelect;

const currentPassport = async (db: DbOrTx, profileId: string) => {
  const [row] = await db
    .select({ passport: passports, m: memberships, p: profiles })
    .from(passports)
    .innerJoin(memberships, eq(memberships.id, passports.membershipId))
    .innerJoin(profiles, eq(profiles.id, passports.profileId))
    .where(eq(passports.profileId, profileId))
    .orderBy(desc(memberships.startDate))
    .limit(1);
  if (!row) throw new AppError("PASSPORT_NOT_FOUND");
  return row;
};
type PassportRow = Awaited<ReturnType<typeof currentPassport>>;

const latestEntry = async (
  db: DbOrTx,
  passportId: string,
  domain: BaselineDomain,
) => {
  const [e] = await db
    .select()
    .from(baselineEntries)
    .where(
      and(
        eq(baselineEntries.passportId, passportId),
        eq(baselineEntries.domain, domain),
      ),
    )
    .orderBy(desc(baselineEntries.version))
    .limit(1);
  return e;
};

const entryView = (e: EntryRow): BaselineEntryView => ({
  domain: e.domain,
  version: e.version,
  status: e.status,
  finding: e.finding,
  measuredOn: e.measuredOn,
  source: e.source,
  reason: e.reason,
  changeReason: e.changeReason,
  recordedBy: { userId: e.recordedBy, name: e.recordedByName },
  recordedAt: e.createdAt.toISOString(),
  validatedBy:
    e.validatedBy && e.validatedByName
      ? { userId: e.validatedBy, name: e.validatedByName }
      : null,
  validatedAt: e.validatedAt?.toISOString() ?? null,
});

const baselineView = async (
  db: DbOrTx,
  { passport, m, p }: PassportRow,
): Promise<BaselineView> => {
  const latest = await db
    .selectDistinctOn([baselineEntries.domain])
    .from(baselineEntries)
    .where(eq(baselineEntries.passportId, passport.id))
    .orderBy(baselineEntries.domain, desc(baselineEntries.version));
  const byDomain = new Map(latest.map((e) => [e.domain, entryView(e)]));
  const domains = BaselineDomain.options.map((domain) => ({
    domain,
    current: byDomain.get(domain) ?? null,
  }));
  return {
    profileId: p.id,
    fullName: p.fullName,
    passportId: passport.id,
    passportNumber: passport.passportNumber,
    coach: m.coachUserId
      ? { userId: m.coachUserId, name: m.coachName ?? "Health Coach" }
      : null,
    domains,
    complete: domains.every((d) => d.current?.validatedAt),
  };
};

const staffPassport = async (
  deps: MemberDeps,
  actor: Principal,
  profileId: string,
) => {
  const row = await currentPassport(deps.db, profileId);
  assertSameHub(actor, row.p.hubId, "PASSPORT_NOT_FOUND");
  return row;
};

const lockPassport = (tx: DbOrTx, passportId: string) =>
  tx.select().from(passports).where(eq(passports.id, passportId)).for("update");

export const getBaseline = async (
  deps: MemberDeps,
  actor: Principal,
  profileId: string,
) => baselineView(deps.db, await staffPassport(deps, actor, profileId));

export const myBaseline = async (deps: MemberDeps, userId: string) => {
  const [p] = await deps.db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.userId, userId));
  if (!p) throw new AppError("PASSPORT_NOT_FOUND");
  return baselineView(deps.db, await currentPassport(deps.db, p.id));
};

/** Health Coach or Doctor records a domain; an existing domain gets a new version with a reason, never an overwrite. */
export const recordBaseline = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  profileId: string,
  domain: BaselineDomain,
  input: RecordBaselineRequest,
) => {
  const row = await staffPassport(deps, actor, profileId);
  if (input.status === "TERSEDIA") {
    const hub = await getHub(deps.db, row.p.hubId);
    if (
      input.measuredOn > localDate(new Date(), hub?.timezone ?? "Asia/Jakarta")
    )
      throw new AppError("VALIDATION_FAILED", {
        detail: "Tanggal pengukuran tidak boleh di masa depan",
      });
  }
  const recordedByName = await staffName(deps, actor.userId);
  return withTransaction(deps.db, async (tx) => {
    await lockPassport(tx, row.passport.id);
    const last = await latestEntry(tx, row.passport.id, domain);
    if (last && !input.changeReason)
      throw new AppError("BASELINE_CHANGE_REASON_REQUIRED");
    const version = (last?.version ?? 0) + 1;
    await tx.insert(baselineEntries).values({
      passportId: row.passport.id,
      domain,
      version,
      status: input.status,
      ...(input.status === "TERSEDIA"
        ? {
            finding: input.finding,
            measuredOn: input.measuredOn,
            source: input.source,
          }
        : { reason: input.reason }),
      changeReason: last ? input.changeReason : null,
      recordedBy: actor.userId,
      recordedByName,
    });
    await recordAudit(tx, ctx, {
      action: "passport.baseline_recorded",
      entity: "paspor_sehat",
      entityId: row.passport.id,
      hubId: row.p.hubId,
      before: last
        ? { domain, version: last.version, status: last.status }
        : undefined,
      after: { domain, version, status: input.status },
      reason: input.changeReason,
    });
    return baselineView(tx, row);
  });
};

/** Only the member's own Health Coach validates, and only the latest version (PO decision 26 Oct 2026). */
export const validateBaseline = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  profileId: string,
  domain: BaselineDomain,
) => {
  const row = await staffPassport(deps, actor, profileId);
  if (row.m.coachUserId !== actor.userId)
    throw forbidden(
      "Hanya Health Coach member ini yang dapat memvalidasi baseline",
    );
  return withTransaction(deps.db, async (tx) => {
    await lockPassport(tx, row.passport.id);
    const last = await latestEntry(tx, row.passport.id, domain);
    if (!last) throw new AppError("BASELINE_NOT_RECORDED");
    if (!last.validatedAt) {
      await tx
        .update(baselineEntries)
        .set({
          validatedBy: actor.userId,
          validatedByName:
            row.m.coachName ?? (await staffName(deps, actor.userId)),
          validatedAt: new Date(),
        })
        .where(eq(baselineEntries.id, last.id));
      await recordAudit(tx, ctx, {
        action: "passport.baseline_validated",
        entity: "paspor_sehat",
        entityId: row.passport.id,
        hubId: row.p.hubId,
        after: { domain, version: last.version },
      });
    }
    return baselineView(tx, row);
  });
};
