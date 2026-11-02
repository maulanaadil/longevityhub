import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import type {
  DecideScreeningRequest,
  HealthInfoRequest,
  ScreeningDetailView,
  ScreeningQueueQuery,
} from "@repo/contracts";
import {
  AppError,
  hubScope,
  withTransaction,
  type ActionContext,
  type DbOrTx,
  type Principal,
} from "@repo/service-kit";
import { hubRefs } from "../../db/schema";
import { profiles } from "../registration/schema";
import { schedules } from "../schedules/schema";
import { screenings } from "./schema";
import {
  assertSameHub,
  cursorOffset,
  getProfile,
  likePattern,
  profileView,
  recordAudit,
  screeningView,
  type MemberDeps,
  type ScreeningRow,
} from "../../shared/data";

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
  q: ScreeningQueueQuery,
) => {
  const scope = hubScope(actor);
  if (scope && !scope.length) return { items: [], nextCursor: null };
  const offset = cursorOffset(q.cursor);
  const waiting = q.status === "MENUNGGU_SKRINING";
  const visit = deps.db
    .select({
      profileId: schedules.profileId,
      startsAt: sql<Date>`min(${schedules.startsAt})`.as("visit_starts_at"),
    })
    .from(schedules)
    .where(
      and(eq(schedules.type, "SKRINING"), eq(schedules.status, "TERJADWAL")),
    )
    .groupBy(schedules.profileId)
    .as("visit");
  const filter = waiting ? q.filter : "SEMUA";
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
    .leftJoin(visit, eq(visit.profileId, screenings.profileId))
    .where(
      and(
        eq(screenings.status, q.status),
        scope ? inArray(screenings.hubId, scope) : undefined,
        q.q
          ? or(
              ilike(profiles.fullName, likePattern(q.q)),
              ilike(profiles.memberNumber, likePattern(q.q)),
            )
          : undefined,
        filter === "HARI_INI"
          ? sql`(${visit.startsAt} at time zone ${hubRefs.timezone})::date = (now() at time zone ${hubRefs.timezone})::date`
          : filter === "BELUM_DIJADWALKAN"
            ? isNull(visit.startsAt)
            : filter === "LEWAT_TENGGAT"
              ? lt(screenings.dueAt, new Date())
              : undefined,
        !waiting && q.healthStatus
          ? eq(screenings.healthStatus, q.healthStatus)
          : undefined,
      ),
    )
    .orderBy(
      filter === "HARI_INI"
        ? asc(visit.startsAt)
        : q.sort
          ? (q.sort === "TERBARU" ? desc : asc)(
              waiting ? screenings.createdAt : screenings.decidedAt,
            )
          : waiting
            ? asc(screenings.dueAt)
            : desc(screenings.decidedAt),
      asc(screenings.id),
    )
    .limit(q.limit + 1)
    .offset(offset);
  const page = rows.slice(0, q.limit);
  const visits = page.length
    ? await deps.db
        .select({
          profileId: schedules.profileId,
          startsAt: schedules.startsAt,
          officerUserId: schedules.officerUserId,
          officerName: schedules.officerName,
        })
        .from(schedules)
        .where(
          and(
            inArray(
              schedules.profileId,
              page.map((r) => r.s.profileId),
            ),
            eq(schedules.type, "SKRINING"),
            eq(schedules.status, "TERJADWAL"),
          ),
        )
        .orderBy(asc(schedules.startsAt))
    : [];
  const visitOf = (profileId: string) => {
    const v = visits.find((x) => x.profileId === profileId);
    return v
      ? {
          startsAt: v.startsAt.toISOString(),
          officer: { userId: v.officerUserId, name: v.officerName },
        }
      : null;
  };
  return {
    items: page.map(({ s, fullName, memberNumber, hubName }) => {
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
        visit: visitOf(s.profileId),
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
        anamnesisComplaintsGoals: input.anamnesis.complaintsGoals,
        anamnesisRelevantHistory: input.anamnesis.relevantHistory || null,
        anamnesisMedicationsAllergies:
          input.anamnesis.medicationsAllergies || null,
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
