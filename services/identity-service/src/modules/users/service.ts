import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { HUB_SCOPED_ROLES, type Role } from "@repo/contracts";
import {
  AppError,
  audit,
  enqueueEvent,
  isUniqueViolation,
  normalizePhone,
  uuidv7,
  withTransaction,
  type ActionContext,
  type Db,
  type DbOrTx,
  type Principal,
} from "@repo/service-kit";
import { roleAssignments, users } from "./schema";
import {
  bumpTokenVersion,
  createInvitationToken,
  getUserOrThrow,
  toMe,
} from "../auth/service";
import { assertHubExists } from "../hubs/service";

/** HUB_LEAD may only grant ADMIN_CRM / HEALTH_COACH in their own hubs; SUPER_ADMIN_IT may grant any staff role. */
export const assertCanGrant = (
  actor: Principal,
  role: Role,
  hubId: string | null,
) => {
  if (actor.roles.includes("SUPER_ADMIN_IT")) return;
  if (
    actor.roles.includes("HUB_LEAD") &&
    (role === "ADMIN_CRM" || role === "HEALTH_COACH") &&
    hubId &&
    actor.hubIds.includes(hubId)
  ) {
    return;
  }
  throw new AppError("ROLE_GRANT_FORBIDDEN");
};

const normalizeHubForRole = (role: Role, hubId?: string) => {
  const scoped = (HUB_SCOPED_ROLES as readonly Role[]).includes(role);
  if (scoped && !hubId)
    throw new AppError("VALIDATION_FAILED", {
      detail: "hubId wajib untuk peran ini",
    });
  return scoped ? hubId! : null;
};

export const inviteStaff = async (
  db: Db,
  ctx: ActionContext,
  actor: Principal,
  input: { email?: string; phone?: string; role: Role; hubId?: string },
) => {
  const hubId = normalizeHubForRole(input.role, input.hubId);
  assertCanGrant(actor, input.role, hubId);
  const phone = input.phone ? normalizePhone(input.phone) : null;
  if (input.phone && !phone) throw new AppError("INVALID_PHONE");
  const email = input.email?.toLowerCase() ?? null;

  return withTransaction(db, async (tx) => {
    if (hubId) await assertHubExists(tx, hubId);
    const userId = uuidv7();
    try {
      await tx.insert(users).values({
        id: userId,
        phone,
        email,
        status: "DIUNDANG",
        createdBy: ctx.actorUserId,
      });
    } catch (err) {
      if (isUniqueViolation(err, "pengguna_telepon_uq"))
        throw new AppError("PHONE_ALREADY_REGISTERED");
      if (isUniqueViolation(err, "pengguna_email_uq"))
        throw new AppError("EMAIL_ALREADY_REGISTERED");
      throw err;
    }
    const [assignment] = await tx
      .insert(roleAssignments)
      .values({
        userId,
        role: input.role,
        hubId,
        assignedBy: ctx.actorUserId,
        createdBy: ctx.actorUserId,
      })
      .returning();
    const invitation = await createInvitationToken(tx, {
      userId,
      role: input.role,
      hubId,
      createdBy: ctx.actorUserId,
    });
    await enqueueEvent(tx, ctx, {
      type: "user.invited.v1",
      aggregateId: userId,
      hubId,
      data: { userId, role: input.role, hubId },
    });
    await enqueueEvent(tx, ctx, {
      type: "role.assigned.v1",
      aggregateId: userId,
      hubId,
      data: { assignmentId: assignment!.id, userId, role: input.role, hubId },
    });
    await audit(tx, ctx, {
      action: "staff.invited",
      entity: "pengguna",
      entityId: userId,
      hubId,
      after: { role: input.role, hubId },
    });
    return {
      invitationId: invitation.invitationId,
      userId,
      token: invitation.token,
      expiresAt: invitation.expiresAt.toISOString(),
    };
  });
};

export const assignRole = async (
  db: Db,
  ctx: ActionContext,
  actor: Principal,
  userId: string,
  input: {
    role: Role;
    hubId?: string;
    effectiveFrom?: string;
    effectiveTo?: string;
  },
) => {
  const hubId = normalizeHubForRole(input.role, input.hubId);
  assertCanGrant(actor, input.role, hubId);
  return withTransaction(db, async (tx) => {
    await getUserOrThrow(tx, userId);
    if (hubId) await assertHubExists(tx, hubId);
    let assignment;
    try {
      [assignment] = await tx
        .insert(roleAssignments)
        .values({
          userId,
          role: input.role,
          hubId,
          effectiveFrom: input.effectiveFrom
            ? new Date(input.effectiveFrom)
            : new Date(),
          effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
          assignedBy: ctx.actorUserId,
          createdBy: ctx.actorUserId,
        })
        .returning();
    } catch (err) {
      if (isUniqueViolation(err))
        throw new AppError("CONFLICT", { detail: "Peran sudah diberikan" });
      throw err;
    }
    await bumpTokenVersion(tx, userId);
    await enqueueEvent(tx, ctx, {
      type: "role.assigned.v1",
      aggregateId: userId,
      hubId,
      data: { assignmentId: assignment!.id, userId, role: input.role, hubId },
    });
    await audit(tx, ctx, {
      action: "role.assigned",
      entity: "penugasan_peran",
      entityId: assignment!.id,
      hubId,
      after: assignment,
    });
    return assignment!;
  });
};

export const revokeRole = async (
  db: Db,
  ctx: ActionContext,
  userId: string,
  assignmentId: string,
  reason?: string,
) =>
  withTransaction(db, async (tx) => {
    const [a] = await tx
      .update(roleAssignments)
      .set({
        revokedAt: new Date(),
        revokeReason: reason ?? null,
        updatedBy: ctx.actorUserId,
      })
      .where(
        and(
          eq(roleAssignments.id, assignmentId),
          eq(roleAssignments.userId, userId),
          isNull(roleAssignments.revokedAt),
        ),
      )
      .returning();
    if (!a)
      throw new AppError("NOT_FOUND", { detail: "Penugasan tidak ditemukan" });
    await bumpTokenVersion(tx, userId);
    await enqueueEvent(tx, ctx, {
      type: "role.revoked.v1",
      aggregateId: userId,
      hubId: a.hubId,
      data: { assignmentId: a.id, userId, role: a.role, hubId: a.hubId },
    });
    await audit(tx, ctx, {
      action: "role.revoked",
      entity: "penugasan_peran",
      entityId: a.id,
      hubId: a.hubId,
      reason,
    });
  });

export const setAccountStatus = async (
  db: Db,
  ctx: ActionContext,
  userId: string,
  action: "deactivate" | "reactivate" | "unlock",
  reason?: string,
) =>
  withTransaction(db, async (tx) => {
    const before = await getUserOrThrow(tx, userId);
    const status = action === "deactivate" ? "NONAKTIF" : "AKTIF";
    if (action !== "deactivate" && before.status === "DIUNDANG") {
      throw new AppError("INVALID_STATUS_TRANSITION", {
        detail: "Akun belum menerima undangan",
      });
    }
    await tx
      .update(users)
      .set({
        status,
        lockedUntil: null,
        failedSignIns: 0,
        updatedBy: ctx.actorUserId,
      })
      .where(eq(users.id, userId));
    if (action === "deactivate") {
      await bumpTokenVersion(tx, userId);
      await enqueueEvent(tx, ctx, {
        type: "user.deactivated.v1",
        aggregateId: userId,
        data: { userId, reason: reason ?? "-" },
      });
    }
    await audit(tx, ctx, {
      action: `account.${action}`,
      entity: "pengguna",
      entityId: userId,
      before: { status: before.status },
      after: { status },
      reason,
    });
  });

export const revokeSessions = async (
  db: Db,
  ctx: ActionContext,
  userId: string,
) =>
  withTransaction(db, async (tx) => {
    await getUserOrThrow(tx, userId);
    await bumpTokenVersion(tx, userId);
    await audit(tx, ctx, {
      action: "auth.sessions_revoked",
      entity: "pengguna",
      entityId: userId,
    });
  });

export const linkProfile = async (
  db: Db,
  ctx: ActionContext,
  userId: string,
  profileId: string,
) =>
  withTransaction(db, async (tx) => {
    const before = await getUserOrThrow(tx, userId);
    if (before.memberProfileId === profileId) return;
    try {
      await tx
        .update(users)
        .set({ memberProfileId: profileId })
        .where(eq(users.id, userId));
    } catch (err) {
      if (isUniqueViolation(err))
        throw new AppError("CONFLICT", {
          detail: "Profil sudah terhubung ke akun lain",
        });
      throw err;
    }
    await audit(tx, ctx, {
      action: "account.profile_linked",
      entity: "pengguna",
      entityId: userId,
      before: { memberProfileId: before.memberProfileId },
      after: { memberProfileId: profileId },
    });
  });

/** Staff list for SUPER_ADMIN_IT (all) or HUB_LEAD (their hubs). */
export const listStaff = async (
  db: Db,
  actor: Principal,
  filter: { hubId?: string; role?: Role },
) => {
  const scopeHubs = actor.roles.includes("SUPER_ADMIN_IT")
    ? undefined
    : actor.hubIds;
  if (filter.hubId && scopeHubs && !scopeHubs.includes(filter.hubId))
    throw new AppError("FORBIDDEN");
  const hubFilter = filter.hubId ? [filter.hubId] : scopeHubs;
  const assignments = await db
    .select()
    .from(roleAssignments)
    .where(
      and(
        isNull(roleAssignments.revokedAt),
        sql`${roleAssignments.role} <> 'MEMBER'`,
        filter.role ? eq(roleAssignments.role, filter.role) : undefined,
        hubFilter
          ? inArray(
              roleAssignments.hubId,
              hubFilter.length ? hubFilter : [uuidv7()],
            )
          : undefined,
      ),
    );
  const userIds = [...new Set(assignments.map((a) => a.userId))];
  if (userIds.length === 0) return [];
  const rows = await db.select().from(users).where(inArray(users.id, userIds));
  return rows.map((u) => {
    const me = toMe(
      u,
      assignments.filter((a) => a.userId === u.id),
    );
    return {
      id: u.id,
      phone: u.phone,
      email: u.email,
      status: u.status,
      assignments: me.assignments,
    };
  });
};

/** Active staff holding a role (optionally in one hub), for other services to pick from (e.g. the Health Coach on a membership). */
export const staffWithRole = async (
  db: DbOrTx,
  q: { role: Role; hubId?: string },
) => {
  const rows = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      hubId: roleAssignments.hubId,
    })
    .from(roleAssignments)
    .innerJoin(users, eq(users.id, roleAssignments.userId))
    .where(
      and(
        eq(roleAssignments.role, q.role),
        isNull(roleAssignments.revokedAt),
        sql`${roleAssignments.effectiveFrom} <= now()`,
        sql`(${roleAssignments.effectiveTo} is null or ${roleAssignments.effectiveTo} > now())`,
        eq(users.status, "AKTIF"),
        q.hubId ? eq(roleAssignments.hubId, q.hubId) : undefined,
      ),
    )
    .orderBy(asc(users.name), asc(users.email));
  return rows.map((r) => ({
    userId: r.userId,
    name: r.name ?? r.email ?? "Tanpa nama",
    email: r.email,
    hubId: r.hubId,
  }));
};
