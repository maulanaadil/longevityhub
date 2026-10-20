import { and, asc, desc, eq, gte, inArray, lt, notExists } from "drizzle-orm";
import type {
  PendingBaselineItem,
  ScheduleStatus,
  ScheduleView,
  UpdateScheduleRequest,
} from "@repo/contracts";
import {
  addBusinessDays,
  AppError,
  hubScope,
  localDate,
  withTransaction,
  type ActionContext,
  type DbOrTx,
  type Principal,
} from "@repo/service-kit";
import type { z } from "zod";
import type { CreateScheduleRequest as CreateSchema } from "@repo/contracts";
import {
  hubRefs,
  memberships,
  profiles,
  schedules,
  screenings,
} from "../db/schema";
import {
  assertSameHub,
  cursorOffset,
  getHub,
  getProfile,
  recordAudit,
  type MemberDeps,
} from "./data";
import { coachesOfHub } from "./membership";

type ScheduleRow = typeof schedules.$inferSelect;
type Joined = {
  s: ScheduleRow;
  fullName: string;
  memberNumber: string | null;
  motivationNote: string | null;
};

const toView = ({
  s,
  fullName,
  memberNumber,
  motivationNote,
}: Joined): ScheduleView => ({
  scheduleId: s.id,
  profileId: s.profileId,
  fullName,
  memberNumber,
  type: s.type,
  startsAt: s.startsAt.toISOString(),
  durationMinutes: s.durationMinutes,
  location: s.location,
  officer: { userId: s.officerUserId, name: s.officerName },
  notes: s.notes,
  motivationNote,
  status: s.status,
  createdAt: s.createdAt.toISOString(),
});

const joined = (db: DbOrTx) =>
  db
    .select({
      s: schedules,
      fullName: profiles.fullName,
      memberNumber: profiles.memberNumber,
      motivationNote: profiles.motivationNote,
    })
    .from(schedules)
    .innerJoin(profiles, eq(profiles.id, schedules.profileId));

const staffName = async (deps: MemberDeps, userId: string) => {
  if (!deps.identity) return "Petugas";
  const me = await deps.identity
    .client<{ name?: string | null; email?: string | null }>(
      `${deps.identity.baseUrl}/internal/users/${userId}`,
    )
    .catch(() => ({ name: null, email: null }));
  return me.name ?? me.email ?? "Petugas";
};

const activeMembership = async (
  db: DbOrTx,
  profileId: string,
  timezone: string,
) => {
  const [m] = await db
    .select()
    .from(memberships)
    .where(
      and(
        eq(memberships.profileId, profileId),
        gte(memberships.endDate, localDate(new Date(), timezone)),
      ),
    )
    .orderBy(desc(memberships.startDate))
    .limit(1);
  return m;
};

/** The first screening happens in person at the hub, so it is scheduled before any membership exists. */
const assertScreeningOpen = async (db: DbOrTx, profileId: string) => {
  const [s] = await db
    .select({ status: screenings.status })
    .from(screenings)
    .where(eq(screenings.profileId, profileId));
  if (s?.status !== "MENUNGGU_SKRINING")
    throw new AppError("INVALID_STATUS_TRANSITION", {
      extra: { screening: s?.status ?? null },
    });
  return null;
};

const requireMembership = async (
  db: DbOrTx,
  p: { id: string; hubId: string },
) => {
  const hub = await getHub(db, p.hubId);
  const membership = await activeMembership(
    db,
    p.id,
    hub?.timezone ?? "Asia/Jakarta",
  );
  if (!membership) throw new AppError("MEMBERSHIP_NOT_ACTIVE");
  return membership.id;
};

export const createSchedule = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  input: z.output<typeof CreateSchema>,
) => {
  const p = await getProfile(deps.db, input.profileId);
  assertSameHub(actor, p.hubId, "REGISTRATION_NOT_FOUND");
  const membershipId =
    input.type === "SKRINING"
      ? await assertScreeningOpen(deps.db, p.id)
      : await requireMembership(deps.db, p);

  let officer = { userId: actor.userId, name: "" };
  if (input.officerUserId && input.officerUserId !== actor.userId) {
    const coach = (await coachesOfHub(deps, p.hubId)).find(
      (c) => c.userId === input.officerUserId,
    );
    if (!coach) throw new AppError("OFFICER_NOT_FOUND");
    officer = { userId: coach.userId, name: coach.name };
  } else {
    officer.name = await staffName(deps, actor.userId);
  }

  return withTransaction(deps.db, async (tx) => {
    const [row] = await tx
      .insert(schedules)
      .values({
        profileId: p.id,
        hubId: p.hubId,
        membershipId,
        type: input.type,
        startsAt: new Date(input.startsAt),
        durationMinutes: input.durationMinutes,
        location: input.location,
        officerUserId: officer.userId,
        officerName: officer.name,
        notes: input.notes || null,
        createdBy: actor.userId,
      })
      .returning();
    await recordAudit(tx, ctx, {
      action: "schedule.created",
      entity: "jadwal_member",
      entityId: row!.id,
      hubId: p.hubId,
      after: {
        type: input.type,
        startsAt: input.startsAt,
        officer: officer.userId,
      },
    });
    return toView({
      s: row!,
      fullName: p.fullName,
      memberNumber: p.memberNumber,
      motivationNote: p.motivationNote,
    });
  });
};

export const updateSchedule = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  scheduleId: string,
  input: UpdateScheduleRequest,
) =>
  withTransaction(deps.db, async (tx) => {
    const [current] = await joined(tx)
      .where(eq(schedules.id, scheduleId))
      .for("update", { of: schedules });
    if (!current) throw new AppError("SCHEDULE_NOT_FOUND");
    assertSameHub(actor, current.s.hubId, "SCHEDULE_NOT_FOUND");
    if (current.s.status !== "TERJADWAL")
      throw new AppError("INVALID_STATUS_TRANSITION", {
        extra: { status: current.s.status },
      });
    const [row] = await tx
      .update(schedules)
      .set({
        ...(input.startsAt ? { startsAt: new Date(input.startsAt) } : {}),
        ...(input.durationMinutes
          ? { durationMinutes: input.durationMinutes }
          : {}),
        ...(input.location ? { location: input.location } : {}),
        ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
        ...(input.status ? { status: input.status } : {}),
      })
      .where(eq(schedules.id, scheduleId))
      .returning();
    await recordAudit(tx, ctx, {
      action: input.status
        ? `schedule.${input.status === "SELESAI" ? "completed" : "cancelled"}`
        : "schedule.updated",
      entity: "jadwal_member",
      entityId: scheduleId,
      hubId: current.s.hubId,
      before: {
        startsAt: current.s.startsAt.toISOString(),
        status: current.s.status,
      },
      after: input,
    });
    return toView({ ...current, s: row! });
  });

export const listSchedules = async (
  deps: MemberDeps,
  actor: Principal,
  q: {
    status: ScheduleStatus;
    profileId?: string;
    from?: string;
    to?: string;
    cursor?: string;
    limit: number;
  },
) => {
  const scope = hubScope(actor);
  if (scope && !scope.length) return { items: [], nextCursor: null };
  const offset = cursorOffset(q.cursor);
  const rows = await joined(deps.db)
    .where(
      and(
        eq(schedules.status, q.status),
        scope ? inArray(schedules.hubId, scope) : undefined,
        q.profileId ? eq(schedules.profileId, q.profileId) : undefined,
        q.from ? gte(schedules.startsAt, new Date(q.from)) : undefined,
        q.to ? lt(schedules.startsAt, new Date(q.to)) : undefined,
      ),
    )
    .orderBy(
      q.status === "TERJADWAL" || q.from
        ? asc(schedules.startsAt)
        : desc(schedules.startsAt),
      asc(schedules.id),
    )
    .limit(q.limit + 1)
    .offset(offset);
  return {
    items: rows.slice(0, q.limit).map(toView),
    nextCursor: rows.length > q.limit ? String(offset + q.limit) : null,
  };
};

/** Active memberships without a baseline yet; the SOP gives Admin/Coach 3 business days after activation. */
export const pendingBaselines = async (
  deps: MemberDeps,
  actor: Principal,
): Promise<{ items: PendingBaselineItem[] }> => {
  const scope = hubScope(actor);
  if (scope && !scope.length) return { items: [] };
  const rows = await deps.db
    .select({
      m: memberships,
      fullName: profiles.fullName,
      memberNumber: profiles.memberNumber,
      timezone: hubRefs.timezone,
    })
    .from(memberships)
    .innerJoin(profiles, eq(profiles.id, memberships.profileId))
    .leftJoin(hubRefs, eq(hubRefs.hubId, memberships.hubId))
    .where(
      and(
        scope ? inArray(memberships.hubId, scope) : undefined,
        gte(memberships.endDate, localDate(new Date(), "Asia/Jakarta")),
        notExists(
          deps.db
            .select({ id: schedules.id })
            .from(schedules)
            .where(
              and(
                eq(schedules.membershipId, memberships.id),
                eq(schedules.type, "BASELINE"),
                inArray(schedules.status, ["TERJADWAL", "SELESAI"]),
              ),
            ),
        ),
      ),
    );
  const now = Date.now();
  return {
    items: rows
      .map(({ m, fullName, memberNumber, timezone }) => {
        const dueAt = addBusinessDays(
          m.createdAt,
          deps.baselineSlaDays,
          timezone ?? "Asia/Jakarta",
          deps.calendar,
        );
        return {
          profileId: m.profileId,
          fullName,
          memberNumber,
          packageName: m.packageName,
          coach:
            m.coachUserId && m.coachName
              ? { userId: m.coachUserId, name: m.coachName }
              : null,
          activatedAt: m.createdAt.toISOString(),
          dueAt: dueAt.toISOString(),
          overdue: dueAt.getTime() < now,
        };
      })
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt)),
  };
};

export const mySchedules = async (deps: MemberDeps, userId: string) => {
  const [p] = await deps.db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId));
  if (!p) throw new AppError("REGISTRATION_NOT_FOUND");
  const now = new Date();
  const upcoming = await joined(deps.db)
    .where(
      and(
        eq(schedules.profileId, p.id),
        eq(schedules.status, "TERJADWAL"),
        gte(schedules.startsAt, now),
      ),
    )
    .orderBy(asc(schedules.startsAt));
  const past = await joined(deps.db)
    .where(and(eq(schedules.profileId, p.id), lt(schedules.startsAt, now)))
    .orderBy(desc(schedules.startsAt))
    .limit(10);
  return {
    items: [...upcoming, ...past].map((row) =>
      toView({ ...row, motivationNote: null }),
    ),
  };
};
