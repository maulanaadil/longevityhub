import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import {
  COACHING_SESSION_MINUTES,
  PROGRAM_WEEKS,
  type BookCoachingRequest,
  type CoachingOptions,
} from "@repo/contracts";
import {
  AppError,
  atLocalTime,
  nextLocalDate,
  withTransaction,
  type ActionContext,
  type DbOrTx,
} from "@repo/service-kit";
import { programs } from "../program/schema";
import { schedules } from "../schedules/schema";
import {
  getHub,
  hubTimezoneOf,
  recordAudit,
  type MemberDeps,
  type ProgramRow,
} from "../../shared/data";
import {
  activeMembership,
  bookableDays,
  hubPlace,
  joined,
  memberProfile,
  officerBusy,
  overlaps,
  toView,
} from "../schedules/service";

const DAY_MS = 86_400_000;

const dayIndex = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;
const addLocalDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS)
    .toISOString()
    .slice(0, 10);

/** Program week 1 starts on the program's start date; weeks are counted in hub-local days. */
export const programWeek = (startDate: string, day: string) =>
  Math.floor((dayIndex(day) - dayIndex(startDate)) / 7) + 1;

const weekRange = (startDate: string, week: number) => ({
  startDate: addLocalDays(startDate, (week - 1) * 7),
  endDate: addLocalDays(startDate, week * 7 - 1),
});

const coachingTimes = (deps: MemberDeps) => {
  const times: string[] = [];
  const open = (deps.calendar.openingHour ?? 8) * 60;
  for (
    let m = open;
    m + COACHING_SESSION_MINUTES <= deps.calendar.closingHour * 60;
    m += COACHING_SESSION_MINUTES
  )
    times.push(
      `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
    );
  return times;
};

const runningProgram = async (db: DbOrTx, profileId: string, lock = false) => {
  const q = db.select().from(programs).where(eq(programs.profileId, profileId));
  const [p] = lock ? await q.for("update") : await q;
  if (!p) throw new AppError("PROGRAM_NOT_FOUND");
  if (p.status !== "BERJALAN" || !p.coachUserId || !p.startDate || !p.endDate)
    throw new AppError("INVALID_STATUS_TRANSITION", {
      extra: { status: p.status },
    });
  return p as ProgramRow & {
    coachUserId: string;
    coachName: string;
    startDate: string;
    endDate: string;
  };
};

const coachingSessions = (db: DbOrTx, profileId: string) =>
  joined(db).where(
    and(
      eq(schedules.profileId, profileId),
      eq(schedules.type, "SESI_COACHING"),
      inArray(schedules.status, ["TERJADWAL", "SELESAI"]),
    ),
  );

export const coachingOptions = async (
  deps: MemberDeps,
  userId: string,
): Promise<CoachingOptions> => {
  const member = await memberProfile(deps.db, userId);
  const p = await runningProgram(deps.db, member.id);
  const hub = await getHub(deps.db, p.hubId);
  const timezone = hubTimezoneOf(hub?.timezone);
  const sessions = await coachingSessions(deps.db, member.id);
  const sessionOf = (week: number) => {
    const { startDate, endDate } = weekRange(p.startDate, week);
    return sessions.find((s) => {
      const day = atLocalTime(startDate, "00:00", timezone).getTime();
      const end = atLocalTime(
        nextLocalDate(endDate),
        "00:00",
        timezone,
      ).getTime();
      return s.s.startsAt.getTime() >= day && s.s.startsAt.getTime() < end;
    });
  };
  const weeks = Array.from({ length: PROGRAM_WEEKS }, (_, i) => {
    const week = i + 1;
    const session = sessionOf(week);
    return {
      week,
      ...weekRange(p.startDate, week),
      session: session ? toView({ ...session, motivationNote: null }) : null,
    };
  });
  const busy = await officerBusy(deps.db, p.coachUserId);
  const times = coachingTimes(deps);
  const days = bookableDays(deps, timezone)
    .filter((date) => date >= p.startDate && date <= p.endDate)
    .map((date) => ({ date, week: programWeek(p.startDate, date) }))
    .filter((d) => weeks[d.week - 1]?.session?.status !== "SELESAI")
    .map((d) => ({
      ...d,
      times: times.filter(
        (time) =>
          !overlaps(
            busy,
            atLocalTime(d.date, time, timezone),
            COACHING_SESSION_MINUTES,
          ),
      ),
    }))
    .filter((d) => d.times.length > 0);
  return {
    coach: { userId: p.coachUserId, name: p.coachName },
    timezone,
    durationMinutes: COACHING_SESSION_MINUTES,
    startDate: p.startDate,
    endDate: p.endDate,
    weeks,
    days,
  };
};

/** Books the week's coaching, or moves it when the week already has one that is not done yet. */
export const bookCoaching = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  input: BookCoachingRequest,
) => {
  const member = await memberProfile(deps.db, userId);
  const hub = await getHub(deps.db, member.hubId);
  const timezone = hubTimezoneOf(hub?.timezone);
  const times = coachingTimes(deps);
  if (!times.includes(input.time))
    throw new AppError("VALIDATION_FAILED", {
      detail: `Pilih jam antara ${times[0]} dan ${times.at(-1)}.`,
    });
  const startsAt = atLocalTime(input.date, input.time, timezone);

  return withTransaction(deps.db, async (tx) => {
    const p = await runningProgram(tx, member.id, true);
    if (
      !bookableDays(deps, timezone).includes(input.date) ||
      input.date < p.startDate ||
      input.date > p.endDate
    )
      throw new AppError("VALIDATION_FAILED", {
        detail: "Pilih hari kerja dalam periode program, mulai besok.",
      });
    const membership = await activeMembership(tx, member.id, timezone);
    if (!membership) throw new AppError("MEMBERSHIP_NOT_ACTIVE");
    const week = programWeek(p.startDate, input.date);
    const range = weekRange(p.startDate, week);
    const [current] = await joined(tx).where(
      and(
        eq(schedules.profileId, member.id),
        eq(schedules.type, "SESI_COACHING"),
        inArray(schedules.status, ["TERJADWAL", "SELESAI"]),
        gte(
          schedules.startsAt,
          atLocalTime(range.startDate, "00:00", timezone),
        ),
        lt(
          schedules.startsAt,
          atLocalTime(nextLocalDate(range.endDate), "00:00", timezone),
        ),
      ),
    );
    if (current?.s.status === "SELESAI")
      throw new AppError("COACHING_WEEK_TAKEN", { extra: { week } });

    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`officer:${p.coachUserId}`}))`,
    );
    if (
      overlaps(
        await officerBusy(tx, p.coachUserId, current?.s.id),
        startsAt,
        COACHING_SESSION_MINUTES,
      )
    )
      throw new AppError("SLOT_UNAVAILABLE");

    if (current) {
      const [row] = await tx
        .update(schedules)
        .set({ startsAt })
        .where(eq(schedules.id, current.s.id))
        .returning();
      await recordAudit(tx, ctx, {
        action: "coaching.rescheduled_by_member",
        entity: "jadwal_member",
        entityId: current.s.id,
        hubId: member.hubId,
        before: { startsAt: current.s.startsAt.toISOString() },
        after: { startsAt: startsAt.toISOString(), week },
      });
      return toView({ ...current, s: row!, motivationNote: null });
    }
    const [row] = await tx
      .insert(schedules)
      .values({
        profileId: member.id,
        hubId: member.hubId,
        membershipId: membership.id,
        type: "SESI_COACHING",
        startsAt,
        durationMinutes: COACHING_SESSION_MINUTES,
        location: hubPlace(hub),
        officerUserId: p.coachUserId,
        officerName: p.coachName,
        notes: `Minggu ${week}`,
        createdBy: userId,
      })
      .returning();
    await recordAudit(tx, ctx, {
      action: "coaching.booked_by_member",
      entity: "jadwal_member",
      entityId: row!.id,
      hubId: member.hubId,
      after: { startsAt: startsAt.toISOString(), week },
    });
    return toView({
      s: row!,
      fullName: member.fullName,
      memberNumber: member.memberNumber,
      motivationNote: null,
      hubTimezone: timezone,
    });
  });
};
