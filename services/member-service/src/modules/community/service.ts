import { and, asc, count, eq, gte, inArray, lt, ne, sql } from "drizzle-orm";
import {
  COMMUNITY_SESSION,
  type Attendance,
  type CommunityEventView,
} from "@repo/contracts";
import {
  AppError,
  atLocalTime,
  hasAnyRole,
  hubScope,
  localDate,
  nextLocalDate,
  uuidv7,
  withTransaction,
  type ActionContext,
  type DbOrTx,
  type Principal,
} from "@repo/service-kit";
import type { z } from "zod";
import type {
  CommunityImageUploadRequest,
  CreateCommunityEventRequest as CreateSchema,
  RecordAttendanceRequest,
  UpdateCommunityEventRequest,
} from "@repo/contracts";
import { communityEvents, communityParticipants } from "./schema";
import {
  assertImageUsable,
  createImageUpload as signImageUpload,
  imageUrls,
} from "./images";
import { hubRefs } from "../../db/schema";
import { profiles } from "../registration/schema";
import { programs } from "../program/schema";
import {
  assertSameHub,
  getHub,
  recordAudit,
  type MemberDeps,
} from "../../shared/data";
import { notify, NOTIFICATION_COPY } from "../notifications/service";
import { hubPlace, memberProfile } from "../schedules/service";

type EventRow = typeof communityEvents.$inferSelect;
type Enrolment = { profileId: string; startDate: string; endDate: string };
const WEEK_MS = 7 * 86_400_000;
const DEFAULT_TIMEZONE = "Asia/Jakarta";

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

export const attendanceLocksAt = (startsAt: Date, timezone: string) =>
  atLocalTime(nextLocalDate(localDate(startsAt, timezone)), "00:00", timezone);

/** Serialises enrolment per hub, so a session created while a program starts cannot miss that member. */
export const lockHubCommunity = (tx: DbOrTx, hubId: string) =>
  tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`community-hub:${hubId}`}))`,
  );

/** Joins each member to the sessions inside their program period, oldest first, skipping weeks they already have. */
export const enrolMembers = async (
  tx: DbOrTx,
  input: {
    events: EventRow[];
    members: Enrolment[];
    timezone: string;
    assignedBy: string;
  },
) => {
  const events = [...input.events].sort(
    (a, b) => a.startsAt.getTime() - b.startsAt.getTime(),
  );
  const first = events[0];
  const last = events.at(-1);
  if (!first || !last || !input.members.length) return [];
  const weekKey = (profileId: string, at: Date) =>
    `${profileId}:${hubWeek(at, input.timezone).start.toISOString()}`;
  const existing = await tx
    .select({
      profileId: communityParticipants.profileId,
      startsAt: communityEvents.startsAt,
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
          input.members.map((m) => m.profileId),
        ),
        ne(communityEvents.status, "DIBATALKAN"),
        gte(
          communityEvents.startsAt,
          hubWeek(first.startsAt, input.timezone).start,
        ),
        lt(
          communityEvents.startsAt,
          hubWeek(last.startsAt, input.timezone).end,
        ),
      ),
    );
  const taken = new Set(existing.map((r) => weekKey(r.profileId, r.startsAt)));
  const joined: { profileId: string; event: EventRow }[] = [];
  for (const event of events) {
    const day = localDate(event.startsAt, input.timezone);
    for (const m of input.members) {
      if (day < m.startDate || day > m.endDate) continue;
      const key = weekKey(m.profileId, event.startsAt);
      if (taken.has(key)) continue;
      taken.add(key);
      joined.push({ profileId: m.profileId, event });
    }
  }
  if (joined.length)
    await tx
      .insert(communityParticipants)
      .values(
        joined.map((j) => ({
          eventId: j.event.id,
          profileId: j.profileId,
          assignedBy: input.assignedBy,
        })),
      )
      .onConflictDoNothing();
  return joined;
};

const timezones = async (db: DbOrTx, hubIds: string[]) => {
  if (!hubIds.length) return new Map<string, string>();
  const rows = await db
    .select({ hubId: hubRefs.hubId, timezone: hubRefs.timezone })
    .from(hubRefs)
    .where(inArray(hubRefs.hubId, [...new Set(hubIds)]));
  return new Map(rows.map((r) => [r.hubId, r.timezone]));
};

const isEditable = (e: EventRow) =>
  e.status === "TERJADWAL" && e.startsAt.getTime() > Date.now();

const toView = (
  e: EventRow,
  timezone: string,
  participantCount: number,
  imageUrl: string | null = null,
  participants: CommunityEventView["participants"] = [],
  myAttendance?: Attendance | null,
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
  imageUrl,
  status: e.status,
  editable: isEditable(e),
  participantCount,
  participants,
  attendanceLocksAt: attendanceLocksAt(e.startsAt, timezone).toISOString(),
  ...(myAttendance === undefined ? {} : { myAttendance }),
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
        attendance: communityParticipants.attendance,
        attendanceRecordedAt: communityParticipants.attendanceRecordedAt,
      })
      .from(communityParticipants)
      .innerJoin(profiles, eq(profiles.id, communityParticipants.profileId))
      .where(eq(communityParticipants.eventId, eventId))
      .orderBy(asc(profiles.fullName))
  ).map((r) => ({
    ...r,
    assignedAt: r.assignedAt.toISOString(),
    attendanceRecordedAt: r.attendanceRecordedAt?.toISOString() ?? null,
  }));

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

/** Health Coach or Admin Hub sets the weekly sesi komunitas (2 jam); every member with a running program joins. */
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
  const rows = await withTransaction(deps.db, async (tx) => {
    await lockHubCommunity(tx, hubId);
    if (input.imageId) await assertImageUsable(deps, tx, hubId, input.imageId);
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
          imageId: input.imageId ?? null,
          createdBy: actor.userId,
        })),
      )
      .returning();
    const running = await tx
      .select({
        profileId: programs.profileId,
        startDate: programs.startDate,
        endDate: programs.endDate,
        userId: profiles.userId,
      })
      .from(programs)
      .innerJoin(profiles, eq(profiles.id, programs.profileId))
      .where(and(eq(programs.hubId, hubId), eq(programs.status, "BERJALAN")));
    const joined = await enrolMembers(tx, {
      events: rows,
      members: running.flatMap((r) =>
        r.startDate && r.endDate
          ? [
              {
                profileId: r.profileId,
                startDate: r.startDate,
                endDate: r.endDate,
              },
            ]
          : [],
      ),
      timezone: hub.timezone,
      assignedBy: actor.userId,
    });
    await recordAudit(tx, ctx, {
      action: "community_event.created",
      entity: "acara_komunitas",
      entityId: seriesId,
      hubId,
      after: {
        startsAt: input.startsAt,
        repeatWeeks: input.repeatWeeks,
        enrolled: new Set(joined.map((j) => j.profileId)).size,
      },
    });
    const userOf = new Map(running.map((r) => [r.profileId, r.userId]));
    const firstEventOf = new Map<string, EventRow>();
    for (const j of joined) {
      const userId = userOf.get(j.profileId);
      if (userId && !firstEventOf.has(userId))
        firstEventOf.set(userId, j.event);
    }
    const usersOf = new Map<string, { event: EventRow; userIds: string[] }>();
    for (const [userId, event] of firstEventOf) {
      const group = usersOf.get(event.id) ?? { event, userIds: [] };
      group.userIds.push(userId);
      usersOf.set(event.id, group);
    }
    for (const { event, userIds } of usersOf.values())
      await notify(tx, ctx, {
        userIds,
        hubId,
        type: "SESI_KOMUNITAS",
        copy: NOTIFICATION_COPY.SESI_KOMUNITAS({
          startsAt: event.startsAt,
          location: event.location,
          timezone: hub.timezone,
        }),
        target: { kind: "COMMUNITY_EVENT", id: event.id },
      });
    return rows;
  });

  const n = await counts(
    deps.db,
    rows.map((r) => r.id),
  );
  const images = await imageUrls(
    deps,
    deps.db,
    rows.map((r) => r.imageId),
  );
  return {
    items: rows.map((r) =>
      toView(
        r,
        hub.timezone,
        n.get(r.id) ?? 0,
        r.imageId ? (images.get(r.imageId) ?? null) : null,
      ),
    ),
  };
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
  const zones = await timezones(
    deps.db,
    rows.map((r) => r.hubId),
  );
  const images = await imageUrls(
    deps,
    deps.db,
    rows.map((r) => r.imageId),
  );
  return {
    items: rows.map((r) =>
      toView(
        r,
        zones.get(r.hubId) ?? DEFAULT_TIMEZONE,
        n.get(r.id) ?? 0,
        r.imageId ? (images.get(r.imageId) ?? null) : null,
      ),
    ),
  };
};

export const eventDetail = async (
  deps: MemberDeps,
  actor: Principal,
  eventId: string,
) => {
  const e = await loadEvent(deps.db, actor, eventId);
  const hub = await getHub(deps.db, e.hubId);
  const participants = await participantsOf(deps.db, e.id);
  const images = await imageUrls(deps, deps.db, [e.imageId]);
  return toView(
    e,
    hub?.timezone ?? DEFAULT_TIMEZONE,
    participants.length,
    e.imageId ? (images.get(e.imageId) ?? null) : null,
    participants,
  );
};

export const createImageUpload = async (
  deps: MemberDeps,
  actor: Principal,
  input: CommunityImageUploadRequest,
) => {
  const hubId = actorHub(actor, input.hubId);
  const hub = await getHub(deps.db, hubId);
  if (!hub) throw new AppError("HUB_NOT_FOUND");
  return signImageUpload(deps, actor, hubId, input);
};

/** The new time stays inside the same hub week: a member holds one session per week. */
export const updateEvent = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  eventId: string,
  input: UpdateCommunityEventRequest,
) => {
  await withTransaction(deps.db, async (tx) => {
    const e = await loadEvent(tx, actor, eventId);
    if (!isEditable(e)) throw new AppError("COMMUNITY_EVENT_LOCKED");
    await lockHubCommunity(tx, e.hubId);
    const hub = await getHub(tx, e.hubId);
    if (!hub) throw new AppError("HUB_NOT_FOUND");

    const startsAt = input.startsAt ? new Date(input.startsAt) : e.startsAt;
    if (input.startsAt) {
      if (startsAt.getTime() <= Date.now())
        throw new AppError("VALIDATION_FAILED", {
          fieldErrors: [
            { path: "startsAt", message: "Pilih waktu yang belum lewat" },
          ],
        });
      const week = hubWeek(e.startsAt, hub.timezone);
      if (startsAt < week.start || startsAt >= week.end)
        throw new AppError("VALIDATION_FAILED", {
          fieldErrors: [
            {
              path: "startsAt",
              message:
                "Pindahkan sesi di dalam minggu yang sama; buat sesi baru untuk minggu lain",
            },
          ],
        });
    }
    if (input.imageId)
      await assertImageUsable(deps, tx, e.hubId, input.imageId);

    const next = {
      startsAt,
      location: input.location || e.location,
      educationTopic: input.educationTopic ?? e.educationTopic,
      exerciseFocus: input.exerciseFocus ?? e.exerciseFocus,
      notes: input.notes === undefined ? e.notes : input.notes,
      imageId: input.imageId === undefined ? e.imageId : input.imageId,
    };
    const before = {
      startsAt: e.startsAt,
      location: e.location,
      educationTopic: e.educationTopic,
      exerciseFocus: e.exerciseFocus,
      notes: e.notes,
      imageId: e.imageId,
    };
    const fields = Object.keys(next) as (keyof typeof next)[];
    const diff = fields.filter((k) =>
      k === "startsAt"
        ? next.startsAt.getTime() !== before.startsAt.getTime()
        : next[k] !== before[k],
    );
    if (!diff.length) return null;

    await tx
      .update(communityEvents)
      .set(next)
      .where(eq(communityEvents.id, e.id));
    await recordAudit(tx, ctx, {
      action: "community_event.updated",
      entity: "acara_komunitas",
      entityId: e.id,
      hubId: e.hubId,
      before: { ...before, startsAt: before.startsAt.toISOString() },
      after: { ...next, startsAt: next.startsAt.toISOString() },
    });
    const participants = await tx
      .select({ userId: profiles.userId })
      .from(communityParticipants)
      .innerJoin(profiles, eq(profiles.id, communityParticipants.profileId))
      .where(eq(communityParticipants.eventId, e.id));
    await notify(tx, ctx, {
      userIds: participants.map((r) => r.userId),
      hubId: e.hubId,
      type: "SESI_KOMUNITAS_DIUBAH",
      copy: NOTIFICATION_COPY.SESI_KOMUNITAS_DIUBAH({
        startsAt: next.startsAt,
        location: next.location,
        timezone: hub.timezone,
      }),
      target: { kind: "COMMUNITY_EVENT", id: e.id },
    });
  });

  return eventDetail(deps, actor, eventId);
};

export const cancelEvent = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  eventId: string,
) => {
  await withTransaction(deps.db, async (tx) => {
    const e = await loadEvent(tx, actor, eventId);
    if (e.status !== "TERJADWAL")
      throw new AppError("INVALID_STATUS_TRANSITION", {
        extra: { status: e.status },
      });
    await tx
      .update(communityEvents)
      .set({ status: "DIBATALKAN" })
      .where(eq(communityEvents.id, e.id));
    await recordAudit(tx, ctx, {
      action: "community_event.cancelled",
      entity: "acara_komunitas",
      entityId: e.id,
      hubId: e.hubId,
    });
  });
  return eventDetail(deps, actor, eventId);
};

/** Any Health Coach of the Hub records attendance from the start until the end of the session day; Admin Hub may correct it later. */
export const recordAttendance = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  eventId: string,
  input: RecordAttendanceRequest,
) => {
  await withTransaction(deps.db, async (tx) => {
    const e = await loadEvent(tx, actor, eventId);
    if (e.status === "DIBATALKAN")
      throw new AppError("INVALID_STATUS_TRANSITION", {
        extra: { status: e.status },
      });
    const now = new Date();
    if (now < e.startsAt) throw new AppError("ATTENDANCE_NOT_OPEN");
    const hub = await getHub(tx, e.hubId);
    const hubAdmin = hasAnyRole(actor, [
      "ADMIN_CRM",
      "HUB_LEAD",
      "SUPER_ADMIN_IT",
    ]);
    if (
      !hubAdmin &&
      now >= attendanceLocksAt(e.startsAt, hub?.timezone ?? DEFAULT_TIMEZONE)
    )
      throw new AppError("ATTENDANCE_LOCKED");

    const current = await tx
      .select({
        profileId: communityParticipants.profileId,
        attendance: communityParticipants.attendance,
      })
      .from(communityParticipants)
      .where(eq(communityParticipants.eventId, e.id));
    const before = new Map(current.map((p) => [p.profileId, p.attendance]));
    const unknown = input.items.flatMap((item, i) =>
      before.has(item.profileId)
        ? []
        : [
            {
              path: `items.${i}.profileId`,
              message: "Member tidak terdaftar di sesi ini",
            },
          ],
    );
    if (unknown.length)
      throw new AppError("VALIDATION_FAILED", { fieldErrors: unknown });

    for (const item of input.items)
      await tx
        .update(communityParticipants)
        .set({
          attendance: item.attendance,
          attendanceRecordedBy: actor.userId,
          attendanceRecordedAt: now,
        })
        .where(
          and(
            eq(communityParticipants.eventId, e.id),
            eq(communityParticipants.profileId, item.profileId),
          ),
        );
    await recordAudit(tx, ctx, {
      action: "community_event.attendance_recorded",
      entity: "acara_komunitas",
      entityId: e.id,
      hubId: e.hubId,
      before: Object.fromEntries(
        input.items.map((item) => [
          item.profileId,
          before.get(item.profileId) ?? null,
        ]),
      ),
      after: Object.fromEntries(
        input.items.map((item) => [item.profileId, item.attendance]),
      ),
    });
  });
  return eventDetail(deps, actor, eventId);
};

export const myEvents = async (deps: MemberDeps, userId: string) => {
  const p = await memberProfile(deps.db, userId);
  const rows = await deps.db
    .select({
      e: communityEvents,
      attendance: communityParticipants.attendance,
    })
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
  const timezone =
    (await getHub(deps.db, p.hubId))?.timezone ?? DEFAULT_TIMEZONE;
  const images = await imageUrls(
    deps,
    deps.db,
    rows.map((r) => r.e.imageId),
  );
  return {
    items: rows.map((r) =>
      toView(
        r.e,
        timezone,
        0,
        r.e.imageId ? (images.get(r.e.imageId) ?? null) : null,
        [],
        r.attendance,
      ),
    ),
  };
};
