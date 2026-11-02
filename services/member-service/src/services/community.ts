import {
  and,
  asc,
  count,
  eq,
  gt,
  gte,
  inArray,
  lt,
  ne,
  sql,
} from "drizzle-orm";
import { COMMUNITY_SESSION, type CommunityEventView } from "@repo/contracts";
import {
  AppError,
  atLocalTime,
  hasAnyRole,
  hubScope,
  localDate,
  uuidv7,
  withTransaction,
  type ActionContext,
  type DbOrTx,
  type Principal,
} from "@repo/service-kit";
import type { z } from "zod";
import type {
  AssignParticipantsRequest as AssignSchema,
  CreateCommunityEventRequest as CreateSchema,
} from "@repo/contracts";
import {
  communityEvents,
  communityParticipants,
  profiles,
  programs,
} from "../db/schema";
import { assertSameHub, getHub, recordAudit, type MemberDeps } from "./data";
import { notify, NOTIFICATION_COPY } from "./notifications";
import { hubPlace, memberProfile } from "./schedules";

type EventRow = typeof communityEvents.$inferSelect;
const WEEK_MS = 7 * 86_400_000;

/** Monday 00:00 to the next Monday 00:00 in hub time; a member joins at most one sesi komunitas per week. */
export const hubWeek = (at: Date, timezone: string) => {
  const day = localDate(at, timezone);
  const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
  const monday = new Date(Date.parse(`${day}T00:00:00Z`) - weekday * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const start = atLocalTime(monday, "00:00", timezone);
  return { start, end: new Date(start.getTime() + WEEK_MS) };
};

/** Locks the member's community sign-ups, then checks the week of `event` has no other session. */
export const assertCommunityWeekFree = async (
  tx: DbOrTx,
  profileId: string,
  event: { id: string; startsAt: Date },
  timezone: string,
) => {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`community:${profileId}`}))`,
  );
  const week = hubWeek(event.startsAt, timezone);
  const [other] = await tx
    .select({ id: communityEvents.id })
    .from(communityParticipants)
    .innerJoin(
      communityEvents,
      eq(communityEvents.id, communityParticipants.eventId),
    )
    .where(
      and(
        eq(communityParticipants.profileId, profileId),
        ne(communityEvents.id, event.id),
        ne(communityEvents.status, "DIBATALKAN"),
        gte(communityEvents.startsAt, week.start),
        lt(communityEvents.startsAt, week.end),
      ),
    )
    .limit(1);
  if (other)
    throw new AppError("COMMUNITY_WEEK_TAKEN", { extra: { profileId } });
};

const toView = (
  e: EventRow,
  participantCount: number,
  participants: CommunityEventView["participants"] = [],
): CommunityEventView => ({
  eventId: e.id,
  seriesId: e.seriesId,
  hubId: e.hubId,
  startsAt: e.startsAt.toISOString(),
  durationMinutes: e.durationMinutes,
  educationMinutes: COMMUNITY_SESSION.educationMinutes,
  exerciseMinutes: COMMUNITY_SESSION.exerciseMinutes,
  location: e.location,
  educationTopic: e.educationTopic,
  exerciseFocus: e.exerciseFocus,
  notes: e.notes,
  status: e.status,
  participantCount,
  participants,
  createdAt: e.createdAt.toISOString(),
});

const counts = async (db: DbOrTx, ids: string[]) => {
  if (!ids.length) return new Map<string, number>();
  const rows = await db
    .select({ eventId: communityParticipants.eventId, n: count() })
    .from(communityParticipants)
    .where(inArray(communityParticipants.eventId, ids))
    .groupBy(communityParticipants.eventId);
  return new Map(rows.map((r) => [r.eventId, r.n]));
};

const participantsOf = async (db: DbOrTx, eventId: string) =>
  (
    await db
      .select({
        profileId: profiles.id,
        fullName: profiles.fullName,
        memberNumber: profiles.memberNumber,
        assignedAt: communityParticipants.assignedAt,
      })
      .from(communityParticipants)
      .innerJoin(profiles, eq(profiles.id, communityParticipants.profileId))
      .where(eq(communityParticipants.eventId, eventId))
      .orderBy(asc(profiles.fullName))
  ).map((r) => ({ ...r, assignedAt: r.assignedAt.toISOString() }));

const loadEvent = async (db: DbOrTx, actor: Principal, eventId: string) => {
  const [e] = await db
    .select()
    .from(communityEvents)
    .where(eq(communityEvents.id, eventId));
  if (!e) throw new AppError("COMMUNITY_EVENT_NOT_FOUND");
  assertSameHub(actor, e.hubId, "COMMUNITY_EVENT_NOT_FOUND");
  return e;
};

const actorHub = (actor: Principal, hubId: string | undefined) => {
  const scope = hubScope(actor);
  if (hubId) {
    if (scope && !scope.includes(hubId)) throw new AppError("HUB_NOT_FOUND");
    return hubId;
  }
  if (scope?.length === 1) return scope[0]!;
  throw new AppError("VALIDATION_FAILED", {
    fieldErrors: [{ path: "hubId", message: "Pilih Hub sesi komunitas" }],
  });
};

/** Admin Hub creates the weekly sesi komunitas (2 jam), optionally repeated for several weeks as one series. */
export const createEvents = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  input: z.output<typeof CreateSchema>,
) => {
  const hubId = actorHub(actor, input.hubId);
  const hub = await getHub(deps.db, hubId);
  if (!hub) throw new AppError("HUB_NOT_FOUND");
  const first = new Date(input.startsAt);
  if (first.getTime() <= Date.now())
    throw new AppError("VALIDATION_FAILED", {
      fieldErrors: [
        { path: "startsAt", message: "Pilih waktu yang belum lewat" },
      ],
    });
  const seriesId = uuidv7();
  return withTransaction(deps.db, async (tx) => {
    const rows = await tx
      .insert(communityEvents)
      .values(
        Array.from({ length: input.repeatWeeks }, (_, i) => ({
          hubId,
          seriesId,
          startsAt: new Date(first.getTime() + i * WEEK_MS),
          durationMinutes: COMMUNITY_SESSION.durationMinutes,
          location: input.location || hubPlace(hub),
          educationTopic: input.educationTopic,
          exerciseFocus: input.exerciseFocus,
          notes: input.notes || null,
          createdBy: actor.userId,
        })),
      )
      .returning();
    await recordAudit(tx, ctx, {
      action: "community_event.created",
      entity: "acara_komunitas",
      entityId: seriesId,
      hubId,
      after: { startsAt: input.startsAt, repeatWeeks: input.repeatWeeks },
    });
    return { items: rows.map((r) => toView(r, 0)) };
  });
};

export const listEvents = async (
  deps: MemberDeps,
  actor: Principal,
  q: { from?: string; to?: string; hubId?: string },
) => {
  const scope = hubScope(actor);
  if (q.hubId && scope && !scope.includes(q.hubId))
    throw new AppError("HUB_NOT_FOUND");
  const from = q.from ? new Date(q.from) : new Date(Date.now() - 86_400_000);
  const rows = await deps.db
    .select()
    .from(communityEvents)
    .where(
      and(
        q.hubId
          ? eq(communityEvents.hubId, q.hubId)
          : scope
            ? inArray(communityEvents.hubId, scope)
            : undefined,
        gte(communityEvents.startsAt, from),
        q.to ? lt(communityEvents.startsAt, new Date(q.to)) : undefined,
      ),
    )
    .orderBy(asc(communityEvents.startsAt))
    .limit(100);
  const n = await counts(
    deps.db,
    rows.map((r) => r.id),
  );
  return { items: rows.map((r) => toView(r, n.get(r.id) ?? 0)) };
};

export const eventDetail = async (
  deps: MemberDeps,
  actor: Principal,
  eventId: string,
) => {
  const e = await loadEvent(deps.db, actor, eventId);
  const participants = await participantsOf(deps.db, e.id);
  return toView(e, participants.length, participants);
};

export const cancelEvent = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  eventId: string,
) =>
  withTransaction(deps.db, async (tx) => {
    const e = await loadEvent(tx, actor, eventId);
    if (e.status !== "TERJADWAL")
      throw new AppError("INVALID_STATUS_TRANSITION", {
        extra: { status: e.status },
      });
    const [row] = await tx
      .update(communityEvents)
      .set({ status: "DIBATALKAN" })
      .where(eq(communityEvents.id, e.id))
      .returning();
    await recordAudit(tx, ctx, {
      action: "community_event.cancelled",
      entity: "acara_komunitas",
      entityId: e.id,
      hubId: e.hubId,
    });
    const participants = await participantsOf(tx, e.id);
    return toView(row!, participants.length, participants);
  });

/** Members with a chosen coach; a Health Coach only sees and assigns their own members. */
const candidatePrograms = (db: DbOrTx, actor: Principal, hubId: string) => {
  const coachOnly =
    hasAnyRole(actor, ["HEALTH_COACH"]) &&
    !hasAnyRole(actor, ["ADMIN_CRM", "HUB_LEAD", "SUPER_ADMIN_IT"]);
  return db
    .select({
      profileId: programs.profileId,
      coachUserId: programs.coachUserId,
      coachName: programs.coachName,
      fullName: profiles.fullName,
      memberNumber: profiles.memberNumber,
    })
    .from(programs)
    .innerJoin(profiles, eq(profiles.id, programs.profileId))
    .where(
      and(
        eq(programs.hubId, hubId),
        inArray(programs.status, ["MENUNGGU_JADWAL", "BERJALAN"]),
        coachOnly ? eq(programs.coachUserId, actor.userId) : undefined,
      ),
    )
    .orderBy(asc(profiles.fullName));
};

export const candidates = async (
  deps: MemberDeps,
  actor: Principal,
  eventId: string,
) => {
  const e = await loadEvent(deps.db, actor, eventId);
  const hub = await getHub(deps.db, e.hubId);
  const week = hubWeek(e.startsAt, hub?.timezone ?? "Asia/Jakarta");
  const rows = await candidatePrograms(deps.db, actor, e.hubId);
  const signups = rows.length
    ? await deps.db
        .select({
          profileId: communityParticipants.profileId,
          eventId: communityParticipants.eventId,
        })
        .from(communityParticipants)
        .innerJoin(
          communityEvents,
          eq(communityEvents.id, communityParticipants.eventId),
        )
        .where(
          and(
            inArray(
              communityParticipants.profileId,
              rows.map((r) => r.profileId),
            ),
            ne(communityEvents.status, "DIBATALKAN"),
            gte(communityEvents.startsAt, week.start),
            lt(communityEvents.startsAt, week.end),
          ),
        )
    : [];
  return {
    items: rows.map((r) => ({
      profileId: r.profileId,
      fullName: r.fullName,
      memberNumber: r.memberNumber,
      coach:
        r.coachUserId && r.coachName
          ? { userId: r.coachUserId, name: r.coachName }
          : null,
      assigned: signups.some(
        (s) => s.profileId === r.profileId && s.eventId === e.id,
      ),
      busyThatWeek: signups.some(
        (s) => s.profileId === r.profileId && s.eventId !== e.id,
      ),
    })),
  };
};

/**
 * Admin Hub or the member's Health Coach adds members to a session; with `wholeSeries` they also join the
 * later sessions of the series, skipping weeks where they already attend another one.
 */
export const assignParticipants = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  eventId: string,
  input: z.output<typeof AssignSchema>,
) => {
  const e = await loadEvent(deps.db, actor, eventId);
  if (e.status !== "TERJADWAL" || e.startsAt.getTime() <= Date.now())
    throw new AppError("INVALID_STATUS_TRANSITION", {
      extra: { status: e.status },
    });
  const hub = await getHub(deps.db, e.hubId);
  const timezone = hub?.timezone ?? "Asia/Jakarta";
  const allowed = await candidatePrograms(deps.db, actor, e.hubId);
  const people = input.profileIds.map((id) => {
    const p = allowed.find((a) => a.profileId === id);
    if (!p)
      throw new AppError("REGISTRATION_NOT_FOUND", {
        extra: { profileId: id },
      });
    return p;
  });
  const later = input.wholeSeries
    ? await deps.db
        .select()
        .from(communityEvents)
        .where(
          and(
            eq(communityEvents.seriesId, e.seriesId),
            eq(communityEvents.status, "TERJADWAL"),
            gt(communityEvents.startsAt, e.startsAt),
          ),
        )
        .orderBy(asc(communityEvents.startsAt))
    : [];

  const added = await withTransaction(deps.db, async (tx) => {
    const newlyAdded: string[] = [];
    for (const person of people) {
      await assertCommunityWeekFree(tx, person.profileId, e, timezone);
      const [row] = await tx
        .insert(communityParticipants)
        .values({
          eventId: e.id,
          profileId: person.profileId,
          assignedBy: actor.userId,
        })
        .onConflictDoNothing()
        .returning();
      if (row) newlyAdded.push(person.profileId);
      for (const next of later) {
        try {
          await tx.transaction(async (sp) => {
            await assertCommunityWeekFree(sp, person.profileId, next, timezone);
            await sp
              .insert(communityParticipants)
              .values({
                eventId: next.id,
                profileId: person.profileId,
                assignedBy: actor.userId,
              })
              .onConflictDoNothing();
          });
        } catch (err) {
          if (!(err instanceof AppError && err.code === "COMMUNITY_WEEK_TAKEN"))
            throw err;
        }
      }
    }
    await recordAudit(tx, ctx, {
      action: "community_event.participants_assigned",
      entity: "acara_komunitas",
      entityId: e.id,
      hubId: e.hubId,
      after: { profileIds: input.profileIds, wholeSeries: input.wholeSeries },
    });
    return newlyAdded;
  });

  if (added.length) {
    const users = await deps.db
      .select({ userId: profiles.userId })
      .from(profiles)
      .where(inArray(profiles.id, added));
    await notify(deps, {
      userIds: users.map((u) => u.userId),
      hubId: e.hubId,
      type: "SESI_KOMUNITAS",
      copy: NOTIFICATION_COPY.SESI_KOMUNITAS({
        startsAt: e.startsAt,
        location: e.location,
        timezone,
      }),
      target: { kind: "COMMUNITY_EVENT", id: e.id },
    });
  }
  return eventDetail(deps, actor, e.id);
};

export const removeParticipant = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  eventId: string,
  profileId: string,
) => {
  const e = await loadEvent(deps.db, actor, eventId);
  const allowed = await candidatePrograms(deps.db, actor, e.hubId);
  if (!allowed.some((a) => a.profileId === profileId))
    throw new AppError("REGISTRATION_NOT_FOUND");
  await withTransaction(deps.db, async (tx) => {
    await tx
      .delete(communityParticipants)
      .where(
        and(
          eq(communityParticipants.eventId, e.id),
          eq(communityParticipants.profileId, profileId),
        ),
      );
    await recordAudit(tx, ctx, {
      action: "community_event.participant_removed",
      entity: "acara_komunitas",
      entityId: e.id,
      hubId: e.hubId,
      after: { profileId },
    });
  });
  return eventDetail(deps, actor, e.id);
};

export const myEvents = async (deps: MemberDeps, userId: string) => {
  const p = await memberProfile(deps.db, userId);
  const rows = await deps.db
    .select({ e: communityEvents })
    .from(communityParticipants)
    .innerJoin(
      communityEvents,
      eq(communityEvents.id, communityParticipants.eventId),
    )
    .where(
      and(
        eq(communityParticipants.profileId, p.id),
        gte(communityEvents.startsAt, new Date(Date.now() - 14 * 86_400_000)),
      ),
    )
    .orderBy(asc(communityEvents.startsAt));
  return { items: rows.map((r) => toView(r.e, 0)) };
};
