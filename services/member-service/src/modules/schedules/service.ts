import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  lt,
  ne,
  notExists,
  sql,
} from "drizzle-orm";
import {
  type BookScreeningVisitRequest,
  type CreateScheduleRequest as CreateSchema,
  type PendingBaselineItem,
  type ScheduleStatus,
  type ScheduleView,
  type ScreeningVisitOptions,
  type UpdateScheduleRequest,
} from "@repo/contracts";
import {
  addBusinessDays,
  AppError,
  atLocalTime,
  isBusinessDate,
  nextLocalDate,
  hubScope,
  localDate,
  withTransaction,
  type ActionContext,
  type DbOrTx,
  type Principal,
} from "@repo/service-kit";
import type { z } from "zod";
import { hubRefs } from "../../db/schema";
import { memberships } from "../membership/schema";
import { profiles } from "../registration/schema";
import { schedules } from "./schema";
import { screenings } from "../screening/schema";
import {
  assertSameHub,
  cursorOffset,
  getHub,
  hubTimezoneOf,
  getProfile,
  recordAudit,
  staffName,
  type MemberDeps,
} from "../../shared/data";
import { coachesOfHub, doctorsOfHub } from "../membership/service";

type ScheduleRow = typeof schedules.$inferSelect;
type Joined = {
  s: ScheduleRow;
  fullName: string;
  memberNumber: string | null;
  motivationNote: string | null;
  hubTimezone: string | null;
};

export const toView = ({
  s,
  fullName,
  memberNumber,
  motivationNote,
  hubTimezone,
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
  hubTimezone: hubTimezoneOf(hubTimezone),
});

export const joined = (db: DbOrTx) =>
  db
    .select({
      s: schedules,
      fullName: profiles.fullName,
      memberNumber: profiles.memberNumber,
      motivationNote: profiles.motivationNote,
      hubTimezone: hubRefs.timezone,
    })
    .from(schedules)
    .innerJoin(profiles, eq(profiles.id, schedules.profileId))
    .leftJoin(hubRefs, eq(hubRefs.hubId, profiles.hubId));

export const activeMembership = async (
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
  if (input.type === "SESI_COACHING")
    throw new AppError("VALIDATION_FAILED", {
      detail: "Sesi coaching dipilih sendiri oleh member di aplikasi.",
    });
  const p = await getProfile(deps.db, input.profileId);
  assertSameHub(actor, p.hubId, "REGISTRATION_NOT_FOUND");
  const membershipId =
    input.type === "SKRINING"
      ? await assertScreeningOpen(deps.db, p.id)
      : await requireMembership(deps.db, p);

  let officer = { userId: actor.userId, name: "" };
  if (input.type === "SKRINING") {
    // SOP Skrining §3: the first screening is done by the appointed Hub doctor.
    if (!input.officerUserId)
      throw new AppError("VALIDATION_FAILED", {
        detail: "Pilih dokter yang melakukan skrining awal.",
      });
    const doctor = (await doctorsOfHub(deps, p.hubId)).find(
      (d) => d.userId === input.officerUserId,
    );
    if (!doctor) throw new AppError("OFFICER_NOT_FOUND");
    officer = { userId: doctor.userId, name: doctor.name };
  } else if (input.officerUserId && input.officerUserId !== actor.userId) {
    const coach = (await coachesOfHub(deps, p.hubId)).find(
      (c) => c.userId === input.officerUserId,
    );
    if (!coach) throw new AppError("OFFICER_NOT_FOUND");
    officer = { userId: coach.userId, name: coach.name };
  } else {
    officer.name = await staffName(deps, actor.userId);
  }

  return withTransaction(deps.db, async (tx) => {
    if (input.type === "SKRINING") {
      await lockOpenScreening(tx, p.id);
      if (await currentVisit(tx, p.id))
        throw new AppError("SCREENING_VISIT_EXISTS");
      await assertDoctorFree(
        tx,
        officer.userId,
        new Date(input.startsAt),
        input.durationMinutes,
      );
    }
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
      hubTimezone: (await getHub(tx, p.hubId))?.timezone ?? null,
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
    const moves = !input.status && !!(input.startsAt || input.durationMinutes);
    const [visit] = await tx
      .select({ officerUserId: schedules.officerUserId })
      .from(schedules)
      .where(and(eq(schedules.id, scheduleId), eq(schedules.type, "SKRINING")));
    // Doctor lock before the row lock, the same order as a member booking.
    if (moves && visit)
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`doctor:${visit.officerUserId}`}))`,
      );
    const [current] = await joined(tx)
      .where(eq(schedules.id, scheduleId))
      .for("update", { of: schedules });
    if (!current) throw new AppError("SCHEDULE_NOT_FOUND");
    assertSameHub(actor, current.s.hubId, "SCHEDULE_NOT_FOUND");
    if (current.s.status !== "TERJADWAL")
      throw new AppError("INVALID_STATUS_TRANSITION", {
        extra: { status: current.s.status },
      });
    if (moves && visit)
      await assertDoctorFree(
        tx,
        current.s.officerUserId,
        input.startsAt ? new Date(input.startsAt) : current.s.startsAt,
        input.durationMinutes ?? current.s.durationMinutes,
        scheduleId,
      );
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
        const hubTimezone = hubTimezoneOf(timezone);
        const dueAt = addBusinessDays(
          m.createdAt,
          deps.baselineSlaDays,
          hubTimezone,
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
          hubTimezone,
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
  const hub = await getHub(deps.db, p.hubId);
  return {
    items: [...upcoming, ...past].map((row) =>
      toView({ ...row, motivationNote: null }),
    ),
    timezone: hubTimezoneOf(hub?.timezone),
  };
};

const VISIT_MINUTES = 60;
const BOOKING_DAYS = 14;

/** Serialises bookings of one member's skrining: the screening row is locked before the visit is read or written. */
const lockOpenScreening = async (tx: DbOrTx, profileId: string) => {
  const [s] = await tx
    .select()
    .from(screenings)
    .where(eq(screenings.profileId, profileId))
    .for("update");
  if (s?.status !== "MENUNGGU_SKRINING")
    throw new AppError("INVALID_STATUS_TRANSITION", {
      extra: { screening: s?.status ?? null },
    });
  return s;
};

const currentVisit = async (db: DbOrTx, profileId: string) => {
  const [row] = await joined(db).where(
    and(
      eq(schedules.profileId, profileId),
      eq(schedules.type, "SKRINING"),
      eq(schedules.status, "TERJADWAL"),
    ),
  );
  return row;
};

export const officerBusy = async (
  db: DbOrTx,
  officerUserId: string,
  exceptScheduleId?: string,
) =>
  (
    await db
      .select({
        startsAt: schedules.startsAt,
        durationMinutes: schedules.durationMinutes,
      })
      .from(schedules)
      .where(
        and(
          eq(schedules.officerUserId, officerUserId),
          eq(schedules.status, "TERJADWAL"),
          exceptScheduleId ? ne(schedules.id, exceptScheduleId) : undefined,
        ),
      )
  ).map((b) => ({
    start: b.startsAt.getTime(),
    end: b.startsAt.getTime() + b.durationMinutes * 60_000,
  }));

export const overlaps = (
  busy: { start: number; end: number }[],
  at: Date,
  minutes: number,
) =>
  busy.some(
    (b) => at.getTime() < b.end && at.getTime() + minutes * 60_000 > b.start,
  );

/** A doctor sees one member at a time; the advisory lock makes two bookings of the same doctor take turns. */
const assertDoctorFree = async (
  tx: DbOrTx,
  doctorUserId: string,
  at: Date,
  minutes: number,
  exceptScheduleId?: string,
) => {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`doctor:${doctorUserId}`}))`,
  );
  if (
    overlaps(await officerBusy(tx, doctorUserId, exceptScheduleId), at, minutes)
  )
    throw new AppError("SLOT_UNAVAILABLE");
};

export const visitTimes = (deps: MemberDeps) => {
  const times: string[] = [];
  const open = (deps.calendar.openingHour ?? 8) * 60;
  for (
    let m = open;
    m + VISIT_MINUTES <= deps.calendar.closingHour * 60;
    m += 30
  )
    times.push(
      `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
    );
  return times;
};

/** Business days from tomorrow (hub local), so a member never books a slot that is already under way. */
export const bookableDays = (deps: MemberDeps, timezone: string) => {
  const days: string[] = [];
  let day = localDate(new Date(), timezone);
  while (days.length < BOOKING_DAYS) {
    day = nextLocalDate(day);
    if (isBusinessDate(day, deps.calendar)) days.push(day);
  }
  return days;
};

export const memberProfile = async (db: DbOrTx, userId: string) => {
  const [p] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId));
  if (!p) throw new AppError("REGISTRATION_NOT_FOUND");
  return p;
};

export const hubPlace = (hub: { name: string } | undefined) =>
  hub?.name.replace(" (DRAF)", "") ?? "Hub";

export const screeningVisitOptions = async (
  deps: MemberDeps,
  userId: string,
  q: { doctorUserId?: string },
): Promise<ScreeningVisitOptions> => {
  const p = await memberProfile(deps.db, userId);
  const [screening] = await deps.db
    .select()
    .from(screenings)
    .where(eq(screenings.profileId, p.id));
  if (screening?.status !== "MENUNGGU_SKRINING")
    throw new AppError("INVALID_STATUS_TRANSITION", {
      extra: { screening: screening?.status ?? null },
    });
  const hub = await getHub(deps.db, p.hubId);
  const timezone = hubTimezoneOf(hub?.timezone);
  const doctors = (await doctorsOfHub(deps, p.hubId)).map((d) => ({
    userId: d.userId,
    name: d.name,
  }));
  const current = await currentVisit(deps.db, p.id);
  const doctorUserId =
    current?.s.officerUserId ??
    doctors.find((d) => d.userId === q.doctorUserId)?.userId ??
    (doctors.length === 1 ? doctors[0]!.userId : null);
  const busy = doctorUserId
    ? await officerBusy(deps.db, doctorUserId, current?.s.id)
    : [];
  const times = visitTimes(deps);
  return {
    doctors,
    doctorUserId,
    location: current?.s.location ?? hubPlace(hub),
    timezone,
    dueAt: screening.dueAt.toISOString(),
    current: current ? toView({ ...current, motivationNote: null }) : null,
    days: bookableDays(deps, timezone)
      .map((date) => ({
        date,
        times: times.filter(
          (time) =>
            !overlaps(busy, atLocalTime(date, time, timezone), VISIT_MINUTES),
        ),
      }))
      .filter((d) => d.times.length > 0),
  };
};

/** Books the member's skrining visit, or moves the one already booked (by the member or Admin Hub) keeping its doctor. */
export const bookScreeningVisit = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  input: BookScreeningVisitRequest,
) => {
  const p = await memberProfile(deps.db, userId);
  const hub = await getHub(deps.db, p.hubId);
  const timezone = hubTimezoneOf(hub?.timezone);
  if (!bookableDays(deps, timezone).includes(input.date))
    throw new AppError("VALIDATION_FAILED", {
      detail: "Pilih hari kerja dalam dua minggu ke depan, mulai besok.",
    });
  const times = visitTimes(deps);
  if (!times.includes(input.time))
    throw new AppError("VALIDATION_FAILED", {
      detail: `Pilih jam antara ${times[0]} dan ${times.at(-1)}.`,
    });
  const doctors = await doctorsOfHub(deps, p.hubId);
  const startsAt = atLocalTime(input.date, input.time, timezone);

  return withTransaction(deps.db, async (tx) => {
    await lockOpenScreening(tx, p.id);
    const current = await currentVisit(tx, p.id);
    const doctor = current
      ? { userId: current.s.officerUserId, name: current.s.officerName }
      : input.doctorUserId
        ? doctors.find((d) => d.userId === input.doctorUserId)
        : doctors.length === 1
          ? doctors[0]
          : undefined;
    if (!doctor)
      throw doctors.length && input.doctorUserId
        ? new AppError("OFFICER_NOT_FOUND")
        : new AppError("VALIDATION_FAILED", {
            detail: doctors.length
              ? "Pilih dokter untuk skrining awal."
              : "Belum ada dokter di Hub ini. Hubungi Admin Hub.",
          });
    await assertDoctorFree(
      tx,
      doctor.userId,
      startsAt,
      VISIT_MINUTES,
      current?.s.id,
    );

    if (current) {
      const [row] = await tx
        .update(schedules)
        .set({ startsAt })
        .where(
          and(
            eq(schedules.id, current.s.id),
            eq(schedules.status, "TERJADWAL"),
          ),
        )
        .returning();
      if (!row) throw new AppError("INVALID_STATUS_TRANSITION");
      await recordAudit(tx, ctx, {
        action: "schedule.rescheduled_by_member",
        entity: "jadwal_member",
        entityId: current.s.id,
        hubId: p.hubId,
        before: { startsAt: current.s.startsAt.toISOString() },
        after: { startsAt: startsAt.toISOString() },
      });
      return toView({ ...current, s: row, motivationNote: null });
    }

    const [row] = await tx
      .insert(schedules)
      .values({
        profileId: p.id,
        hubId: p.hubId,
        membershipId: null,
        type: "SKRINING",
        startsAt,
        durationMinutes: VISIT_MINUTES,
        location: hubPlace(hub),
        officerUserId: doctor.userId,
        officerName: doctor.name,
        notes: null,
        createdBy: userId,
      })
      .returning();
    await recordAudit(tx, ctx, {
      action: "schedule.booked_by_member",
      entity: "jadwal_member",
      entityId: row!.id,
      hubId: p.hubId,
      after: { type: "SKRINING", startsAt: startsAt.toISOString() },
    });
    return toView({
      s: row!,
      fullName: p.fullName,
      memberNumber: p.memberNumber,
      motivationNote: null,
      hubTimezone: timezone,
    });
  });
};
