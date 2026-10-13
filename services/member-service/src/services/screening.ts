import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type {
  DecideScreeningRequest,
  HealthInfoRequest,
  ScreeningDetailView,
  ScreeningStatus,
} from "@repo/contracts";
import {
  AppError,
  hubScope,
  withTransaction,
  type ActionContext,
  type DbOrTx,
  type Principal,
} from "@repo/service-kit";
import { hubRefs, profiles, screenings } from "../db/schema";
import {
  assertSameHub,
  cursorOffset,
  getProfile,
  profileView,
  recordAudit,
  screeningView,
  type MemberDeps,
  type ScreeningRow,
} from "./data";

const getScreeningRow = async (
  db: DbOrTx,
  actor: Principal,
  screeningId: string,
  opts: { lock?: boolean } = {},
) => {
  const q = db.select().from(screenings).where(eq(screenings.id, screeningId));
  const [s] = opts.lock ? await q.for("update") : await q;
  if (!s) throw new AppError("SCREENING_NOT_FOUND");
  assertSameHub(actor, s.hubId, "SCREENING_NOT_FOUND");
  return s;
};

const detailView = async (
  db: DbOrTx,
  s: ScreeningRow,
): Promise<ScreeningDetailView> => {
  const { screening: _, ...profile } = await profileView(
    db,
    await getProfile(db, s.profileId),
  );
  return { ...screeningView(s), profile };
};

export const listScreenings = async (
  deps: MemberDeps,
  actor: Principal,
  q: { status: ScreeningStatus; cursor?: string; limit: number },
) => {
  const scope = hubScope(actor);
  if (scope && !scope.length) return { items: [], nextCursor: null };
  const offset = cursorOffset(q.cursor);
  const rows = await deps.db
    .select({
      s: screenings,
      fullName: profiles.fullName,
      memberNumber: profiles.memberNumber,
      hubName: hubRefs.name,
    })
    .from(screenings)
    .innerJoin(profiles, eq(profiles.id, screenings.profileId))
    .leftJoin(hubRefs, eq(hubRefs.hubId, screenings.hubId))
    .where(
      and(
        eq(screenings.status, q.status),
        scope ? inArray(screenings.hubId, scope) : undefined,
      ),
    )
    .orderBy(
      q.status === "MENUNGGU_SKRINING"
        ? asc(screenings.dueAt)
        : desc(screenings.decidedAt),
      asc(screenings.id),
    )
    .limit(q.limit + 1)
    .offset(offset);
  return {
    items: rows
      .slice(0, q.limit)
      .map(({ s, fullName, memberNumber, hubName }) => {
        const v = screeningView(s);
        return {
          screeningId: s.id,
          profileId: s.profileId,
          fullName,
          memberNumber,
          hubId: s.hubId,
          hubName,
          status: v.status,
          dueAt: v.dueAt,
          overdue: v.overdue,
          healthInfoSubmitted: !!v.healthInfo,
          healthStatus: v.healthStatus,
        };
      }),
    nextCursor: rows.length > q.limit ? String(offset + q.limit) : null,
  };
};

export const getScreening = async (
  deps: MemberDeps,
  actor: Principal,
  screeningId: string,
) => detailView(deps.db, await getScreeningRow(deps.db, actor, screeningId));

/** Only a doctor sets the status (SOP Skrining §6), after the member's health info is in; it is final for this screening. */
export const decide = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  screeningId: string,
  input: DecideScreeningRequest,
) =>
  withTransaction(deps.db, async (tx) => {
    const s = await getScreeningRow(tx, actor, screeningId, { lock: true });
    if (s.status !== "MENUNGGU_SKRINING")
      throw new AppError("INVALID_STATUS_TRANSITION", {
        extra: { status: s.status },
      });
    if (!s.healthInfoSubmittedAt) throw new AppError("HEALTH_INFO_REQUIRED");
    const [decided] = await tx
      .update(screenings)
      .set({
        status: "SELESAI",
        examination: input.examination,
        clinicalAssessment: input.clinicalAssessment,
        healthStatus: input.healthStatus,
        directive: input.directive,
        directiveNotes: input.directiveNotes || null,
        location: input.location || null,
        doctorId: actor.userId,
        decidedAt: new Date(),
      })
      .where(eq(screenings.id, s.id))
      .returning();
    await recordAudit(tx, ctx, {
      action: "screening.decided",
      entity: "skrining_awal",
      entityId: s.id,
      hubId: s.hubId,
      before: { status: s.status },
      after: {
        status: "SELESAI",
        healthStatus: input.healthStatus,
        directive: input.directive,
      },
    });
    return detailView(tx, decided!);
  });

/** Informasi kesehatan awal (SOP Registrasi langkah 4); editable until the doctor decides. */
export const submitHealthInfo = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  input: HealthInfoRequest,
) =>
  withTransaction(deps.db, async (tx) => {
    const [row] = await tx
      .select({ s: screenings })
      .from(screenings)
      .innerJoin(profiles, eq(profiles.id, screenings.profileId))
      .where(eq(profiles.userId, userId))
      .for("update");
    if (!row) throw new AppError("SCREENING_NOT_FOUND");
    const s = row.s;
    if (s.status !== "MENUNGGU_SKRINING")
      throw new AppError("INVALID_STATUS_TRANSITION", {
        extra: { status: s.status },
      });
    const [updated] = await tx
      .update(screenings)
      .set({ ...input, healthInfoSubmittedAt: new Date() })
      .where(eq(screenings.id, s.id))
      .returning();
    await recordAudit(tx, ctx, {
      action: "screening.health_info_submitted",
      entity: "skrining_awal",
      entityId: s.id,
      hubId: s.hubId,
      after: { redFlags: input.redFlags },
    });
    return screeningView(updated!);
  });
