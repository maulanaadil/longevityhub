import { addDays, format } from "date-fns";
import { and, asc, desc, eq, gte, inArray, max } from "drizzle-orm";
import {
  agreementsComplete,
  PROGRAM_WEEKS,
  type AgreementRecordView,
  type ImplementationRequest,
  type ProgramContent,
  type ProgramDecisionRequest,
  type ProgramDetailView,
  type ProgramQueueItem,
  type ProgramStatus,
} from "@repo/contracts";
import {
  AppError,
  hasAnyRole,
  hubScope,
  localDate,
  withTransaction,
  type ActionContext,
  type DbOrTx,
  type Principal,
  type Tx,
} from "@repo/service-kit";
import { communityEvents } from "../community/schema";
import { hubRefs } from "../../db/schema";
import { memberships } from "../membership/schema";
import { profiles } from "../registration/schema";
import { programs, programVersions } from "./schema";
import { screenings } from "../screening/schema";
import {
  assertSameHub,
  cursorOffset,
  getHub,
  getProfile,
  profileView,
  programView,
  recordAudit,
  staffName,
  withoutClinicalNotes,
  type MemberDeps,
  type ProgramRow,
} from "../../shared/data";
import { enrolMembers, lockHubCommunity } from "../community/service";
import { coachesOfHub } from "../membership/service";
import {
  hubStaffIds,
  notify,
  NOTIFICATION_COPY,
  requireStaff,
} from "../notifications/service";
import {
  activeMembership,
  hubPlace,
  memberProfile,
} from "../schedules/service";

const HUB_ADMIN_ROLES = ["ADMIN_CRM", "HUB_LEAD"] as const;
const DOCTOR_QUEUE: ProgramStatus[] = ["MENUNGGU_PROGRAM", "PERLU_REVISI"];

const isDoctor = (actor: Principal) => hasAnyRole(actor, ["DOKTER"]);

const programTarget = (programId: string) =>
  ({ kind: "PROGRAM", id: programId }) as const;

/**
 * Opens the Order program once every required agreement is accepted (called inside the agreements
 * transaction). Returns the new program, or null when it already exists or agreements are incomplete.
 */
export const openProgramOrder = async (
  tx: DbOrTx,
  profile: { id: string; hubId: string },
  records: AgreementRecordView[],
) => {
  if (!agreementsComplete(records)) return null;
  const [row] = await tx
    .insert(programs)
    .values({ profileId: profile.id, hubId: profile.hubId })
    .onConflictDoNothing({ target: programs.profileId })
    .returning();
  return row ?? null;
};

export const hubDoctorIds = (deps: MemberDeps, hubId: string) =>
  hubStaffIds(deps, hubId, ["DOKTER"]);

export const hubAdminIds = (deps: MemberDeps, hubId: string) =>
  hubStaffIds(deps, hubId, HUB_ADMIN_ROLES);

/** `doctorIds` comes from `hubDoctorIds` before the transaction; null fails the action so it can be retried. */
export const notifyProgramOrdered = async (
  tx: Tx,
  ctx: ActionContext,
  program: ProgramRow,
  doctorIds: string[] | null,
) =>
  notify(tx, ctx, {
    userIds: requireStaff(doctorIds),
    hubId: program.hubId,
    type: "ORDER_PROGRAM",
    copy: NOTIFICATION_COPY.ORDER_PROGRAM(),
    target: programTarget(program.id),
  });

/** Admin Hub can schedule the implementation once the coach is chosen and the membership is active. */
const notifyReadyForImplementation = async (
  tx: Tx,
  ctx: ActionContext,
  program: ProgramRow,
  adminIds: string[] | null,
) =>
  notify(tx, ctx, {
    userIds: requireStaff(adminIds),
    hubId: program.hubId,
    type: "PERLU_JADWAL_PELAKSANAAN",
    copy: NOTIFICATION_COPY.PERLU_JADWAL_PELAKSANAAN(),
    target: programTarget(program.id),
  });

const lockProgram = async (tx: DbOrTx, programId: string) => {
  const [row] = await tx
    .select()
    .from(programs)
    .where(eq(programs.id, programId))
    .for("update");
  if (!row) throw new AppError("PROGRAM_NOT_FOUND");
  return row;
};

const lockMemberProgram = async (tx: DbOrTx, profileId: string) => {
  const [row] = await tx
    .select()
    .from(programs)
    .where(eq(programs.profileId, profileId))
    .for("update");
  if (!row) throw new AppError("PROGRAM_NOT_FOUND");
  return row;
};

const assertStatus = (p: ProgramRow, allowed: ProgramStatus[]) => {
  if (!allowed.includes(p.status))
    throw new AppError("INVALID_STATUS_TRANSITION", {
      extra: { status: p.status },
    });
};

const hasActiveMembership = async (db: DbOrTx, p: ProgramRow) => {
  const hub = await getHub(db, p.hubId);
  return !!(await activeMembership(
    db,
    p.profileId,
    hub?.timezone ?? "Asia/Jakarta",
  ));
};

export const myProgram = async (deps: MemberDeps, userId: string) => {
  const p = await memberProfile(deps.db, userId);
  const [row] = await deps.db
    .select()
    .from(programs)
    .where(eq(programs.profileId, p.id));
  if (!row) throw new AppError("PROGRAM_NOT_FOUND");
  return programView(deps.db, row);
};

export const listPrograms = async (
  deps: MemberDeps,
  actor: Principal,
  q: { status?: ProgramStatus; cursor?: string; limit: number },
) => {
  const doctor = isDoctor(actor);
  const statuses = q.status
    ? [q.status]
    : doctor
      ? DOCTOR_QUEUE
      : (["MENUNGGU_JADWAL"] as ProgramStatus[]);
  const scope = hubScope(actor);
  const offset = cursorOffset(q.cursor);
  const rows = await deps.db
    .select({
      p: programs,
      fullName: profiles.fullName,
      memberNumber: profiles.memberNumber,
      hubName: hubRefs.name,
      timezone: hubRefs.timezone,
      healthStatus: screenings.healthStatus,
    })
    .from(programs)
    .innerJoin(profiles, eq(profiles.id, programs.profileId))
    .leftJoin(hubRefs, eq(hubRefs.hubId, programs.hubId))
    .leftJoin(screenings, eq(screenings.profileId, programs.profileId))
    .where(
      and(
        inArray(programs.status, statuses),
        scope ? inArray(programs.hubId, scope) : undefined,
      ),
    )
    .orderBy(asc(programs.updatedAt), asc(programs.id))
    .limit(q.limit + 1)
    .offset(offset);
  const page = rows.slice(0, q.limit);
  const ids = page.map((r) => r.p.id);
  const profileIds = page.map((r) => r.p.profileId);

  const rejections = new Map<string, string | null>();
  if (doctor && ids.length) {
    const latest = await deps.db
      .selectDistinctOn([programVersions.programId], {
        programId: programVersions.programId,
        reason: programVersions.rejectionReason,
      })
      .from(programVersions)
      .where(inArray(programVersions.programId, ids))
      .orderBy(programVersions.programId, desc(programVersions.version));
    latest.forEach((v) => rejections.set(v.programId, v.reason));
  }
  const active = new Set<string>();
  if (profileIds.length) {
    const rows = await deps.db
      .select({
        profileId: memberships.profileId,
        endDate: memberships.endDate,
        hubId: memberships.hubId,
      })
      .from(memberships)
      .where(inArray(memberships.profileId, profileIds));
    const tz = new Map(
      page.map((r) => [r.p.profileId, r.timezone ?? "Asia/Jakarta"]),
    );
    rows.forEach((m) => {
      if (m.endDate >= localDate(new Date(), tz.get(m.profileId)!))
        active.add(m.profileId);
    });
  }

  const items: ProgramQueueItem[] = page.map((r) => ({
    programId: r.p.id,
    profileId: r.p.profileId,
    fullName: r.fullName,
    memberNumber: r.memberNumber,
    hubId: r.p.hubId,
    hubName: r.hubName,
    status: r.p.status,
    orderedAt: r.p.orderedAt.toISOString(),
    updatedAt: r.p.updatedAt.toISOString(),
    healthStatus: doctor ? r.healthStatus : null,
    coach:
      r.p.coachUserId && r.p.coachName
        ? { userId: r.p.coachUserId, name: r.p.coachName }
        : null,
    membershipActive: active.has(r.p.profileId),
    rejectionReason:
      doctor && r.p.status === "PERLU_REVISI"
        ? (rejections.get(r.p.id) ?? null)
        : null,
  }));
  return {
    items,
    nextCursor: rows.length > q.limit ? String(offset + q.limit) : null,
  };
};

/** Doctors read everything; the member's coach reads the program; Admin Hub sees the status only. */
export const programDetail = async (
  deps: MemberDeps,
  actor: Principal,
  programId: string,
): Promise<ProgramDetailView> => {
  const [row] = await deps.db
    .select()
    .from(programs)
    .where(eq(programs.id, programId));
  if (!row) throw new AppError("PROGRAM_NOT_FOUND");
  assertSameHub(actor, row.hubId, "PROGRAM_NOT_FOUND");
  const doctor = isDoctor(actor);
  const coach = row.coachUserId === actor.userId;
  if (hasAnyRole(actor, ["HEALTH_COACH"]) && !doctor && !coach)
    throw new AppError("PROGRAM_NOT_FOUND");
  const profile = await profileView(
    deps.db,
    await getProfile(deps.db, row.profileId),
  );
  const { program: _, ...rest } = doctor
    ? profile
    : withoutClinicalNotes(profile);
  return {
    ...(await programView(deps.db, row, { content: doctor || coach })),
    profile: rest,
  };
};

export const submitVersion = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  programId: string,
  content: ProgramContent,
) => {
  const authorName = await staffName(deps, actor.userId);
  await withTransaction(deps.db, async (tx) => {
    const p = await lockProgram(tx, programId);
    assertSameHub(actor, p.hubId, "PROGRAM_NOT_FOUND");
    assertStatus(p, [
      "MENUNGGU_PROGRAM",
      "PERLU_REVISI",
      "MENUNGGU_PERSETUJUAN",
    ]);
    const [{ last }] = (await tx
      .select({ last: max(programVersions.version) })
      .from(programVersions)
      .where(eq(programVersions.programId, p.id))) as [{ last: number | null }];
    const version = (last ?? 0) + 1;
    await tx.insert(programVersions).values({
      programId: p.id,
      version,
      exercises: content.exercises,
      mealPattern: content.mealPattern,
      nutrition: content.nutrition,
      notes: content.notes || null,
      createdBy: actor.userId,
      createdByName: authorName,
    });
    await tx
      .update(programs)
      .set({ status: "MENUNGGU_PERSETUJUAN" })
      .where(eq(programs.id, p.id));
    await recordAudit(tx, ctx, {
      action: "program.version_submitted",
      entity: "program_member",
      entityId: p.id,
      hubId: p.hubId,
      before: { status: p.status },
      after: { status: "MENUNGGU_PERSETUJUAN", version },
    });
    const profile = await getProfile(tx, p.profileId);
    await notify(tx, ctx, {
      userIds: [profile.userId],
      hubId: p.hubId,
      type: "PROGRAM_SIAP_DITINJAU",
      copy: NOTIFICATION_COPY.PROGRAM_SIAP_DITINJAU(),
      target: programTarget(p.id),
    });
  });
  return programDetail(deps, actor, programId);
};

/** The member approves the latest version, or rejects it with a reason so the doctor can revise it. */
export const decideProgram = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  input: ProgramDecisionRequest,
) => {
  const member = await memberProfile(deps.db, userId);
  await withTransaction(deps.db, async (tx) => {
    const p = await lockMemberProgram(tx, member.id);
    assertStatus(p, ["MENUNGGU_PERSETUJUAN"]);
    const [latest] = await tx
      .select()
      .from(programVersions)
      .where(eq(programVersions.programId, p.id))
      .orderBy(desc(programVersions.version))
      .limit(1);
    if (!latest || latest.decision)
      throw new AppError("INVALID_STATUS_TRANSITION", {
        extra: { status: p.status },
      });
    const rejected = input.decision === "DITOLAK";
    await tx
      .update(programVersions)
      .set({
        decision: input.decision,
        rejectionReason: rejected ? input.reason : null,
        decidedAt: new Date(),
      })
      .where(eq(programVersions.id, latest.id));
    const status: ProgramStatus = rejected ? "PERLU_REVISI" : "PILIH_COACH";
    await tx.update(programs).set({ status }).where(eq(programs.id, p.id));
    await recordAudit(tx, ctx, {
      action: rejected
        ? "program.rejected_by_member"
        : "program.approved_by_member",
      entity: "program_member",
      entityId: p.id,
      hubId: p.hubId,
      before: { status: p.status },
      after: { status, version: latest.version },
      reason: rejected ? input.reason : undefined,
    });
    await notify(tx, ctx, {
      userIds: [latest.createdBy],
      hubId: p.hubId,
      type: rejected ? "PROGRAM_DITOLAK" : "PROGRAM_DISETUJUI",
      copy: rejected
        ? NOTIFICATION_COPY.PROGRAM_DITOLAK()
        : NOTIFICATION_COPY.PROGRAM_DISETUJUI(),
      target: programTarget(p.id),
    });
  });
  return profileView(deps.db, await getProfile(deps.db, member.id));
};

export const coachOptions = async (deps: MemberDeps, userId: string) => {
  const member = await memberProfile(deps.db, userId);
  const coaches = await coachesOfHub(deps, member.hubId);
  return { items: coaches.map((c) => ({ userId: c.userId, name: c.name })) };
};

/** The member picks a Health Coach of their hub; it can still change until Admin Hub schedules the program. */
export const chooseCoach = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  coachUserId: string,
) => {
  const member = await memberProfile(deps.db, userId);
  const coach = (await coachesOfHub(deps, member.hubId)).find(
    (c) => c.userId === coachUserId,
  );
  if (!coach) throw new AppError("COACH_NOT_FOUND");
  const adminIds = await hubAdminIds(deps, member.hubId);
  await withTransaction(deps.db, async (tx) => {
    const p = await lockMemberProgram(tx, member.id);
    assertStatus(p, ["PILIH_COACH", "MENUNGGU_JADWAL"]);
    const [updated] = await tx
      .update(programs)
      .set({
        status: "MENUNGGU_JADWAL",
        coachUserId: coach.userId,
        coachName: coach.name,
        coachChosenAt: new Date(),
      })
      .where(eq(programs.id, p.id))
      .returning();
    const hub = await getHub(tx, p.hubId);
    const membership = await activeMembership(
      tx,
      p.profileId,
      hub?.timezone ?? "Asia/Jakarta",
    );
    if (membership)
      await tx
        .update(memberships)
        .set({ coachUserId: coach.userId, coachName: coach.name })
        .where(eq(memberships.id, membership.id));
    await recordAudit(tx, ctx, {
      action: "program.coach_chosen",
      entity: "program_member",
      entityId: p.id,
      hubId: p.hubId,
      before: { status: p.status, coachUserId: p.coachUserId },
      after: { status: "MENUNGGU_JADWAL", coachUserId: coach.userId },
    });
    if (p.status === "PILIH_COACH" && membership && updated)
      await notifyReadyForImplementation(tx, ctx, updated, adminIds);
  });
  return profileView(deps.db, await getProfile(deps.db, member.id));
};

/**
 * Called in the invoice-paid transaction: a member who already chose a coach is now ready to be
 * scheduled. The program lock serialises this with `chooseCoach`, so exactly one of them notifies.
 */
export const afterMembershipActivated = async (
  tx: Tx,
  ctx: ActionContext,
  profileId: string,
  adminIds: string[] | null,
) => {
  const [p] = await tx
    .select()
    .from(programs)
    .where(eq(programs.profileId, profileId))
    .for("update");
  if (p?.status === "MENUNGGU_JADWAL")
    await notifyReadyForImplementation(tx, ctx, p, adminIds);
};

/** Admin Hub sets the 12-week period; the member joins every weekly sesi komunitas at the Hub inside it. */
export const scheduleImplementation = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  programId: string,
  input: ImplementationRequest,
) => {
  await withTransaction(deps.db, async (tx) => {
    const p = await lockProgram(tx, programId);
    assertSameHub(actor, p.hubId, "PROGRAM_NOT_FOUND");
    assertStatus(p, ["MENUNGGU_JADWAL"]);
    if (!(await hasActiveMembership(tx, p)))
      throw new AppError("MEMBERSHIP_NOT_ACTIVE");
    const hub = await getHub(tx, p.hubId);
    const timezone = hub?.timezone ?? "Asia/Jakarta";
    if (input.startDate < localDate(new Date(), timezone))
      throw new AppError("VALIDATION_FAILED", {
        fieldErrors: [
          {
            path: "startDate",
            message: "Tanggal mulai tidak boleh sebelum hari ini",
          },
        ],
      });
    const endDate = format(
      addDays(new Date(`${input.startDate}T12:00:00`), PROGRAM_WEEKS * 7 - 1),
      "yyyy-MM-dd",
    );

    await lockHubCommunity(tx, p.hubId);
    const upcoming = await tx
      .select()
      .from(communityEvents)
      .where(
        and(
          eq(communityEvents.hubId, p.hubId),
          eq(communityEvents.status, "TERJADWAL"),
          gte(communityEvents.startsAt, new Date()),
        ),
      );
    const joined = (
      await enrolMembers(tx, {
        events: upcoming,
        members: [
          { profileId: p.profileId, startDate: input.startDate, endDate },
        ],
        timezone,
        assignedBy: actor.userId,
      })
    ).map((j) => j.event);

    await tx
      .update(programs)
      .set({
        status: "BERJALAN",
        startDate: input.startDate,
        endDate,
        scheduledBy: actor.userId,
        scheduledAt: new Date(),
      })
      .where(eq(programs.id, p.id));
    await recordAudit(tx, ctx, {
      action: "program.implementation_scheduled",
      entity: "program_member",
      entityId: p.id,
      hubId: p.hubId,
      before: { status: p.status },
      after: {
        status: "BERJALAN",
        startDate: input.startDate,
        endDate,
        communityEvents: joined.map((e) => e.id),
      },
    });
    const profile = await getProfile(tx, p.profileId);
    const args = { startDate: input.startDate, timezone };
    await notify(tx, ctx, {
      userIds: [profile.userId],
      hubId: p.hubId,
      type: "PROGRAM_BERJALAN",
      copy: NOTIFICATION_COPY.PROGRAM_BERJALAN(args),
      target: programTarget(p.id),
    });
    if (p.coachUserId)
      await notify(tx, ctx, {
        userIds: [p.coachUserId],
        hubId: p.hubId,
        type: "PROGRAM_BERJALAN",
        copy: NOTIFICATION_COPY.PROGRAM_BERJALAN_COACH(args),
        target: programTarget(p.id),
      });
    const [first] = joined;
    if (first)
      await notify(tx, ctx, {
        userIds: [profile.userId],
        hubId: p.hubId,
        type: "SESI_KOMUNITAS",
        copy: NOTIFICATION_COPY.SESI_KOMUNITAS({
          startsAt: first.startsAt,
          hub: hubPlace(hub),
          timezone,
        }),
        target: { kind: "COMMUNITY_EVENT", id: first.id },
      });
  });
  return programDetail(deps, actor, programId);
};
