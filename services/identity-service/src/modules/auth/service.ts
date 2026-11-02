import { and, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import {
  isStaffRole,
  type MeResponse,
  type Role,
  type TokenResponse,
} from "@repo/contracts";
import {
  AppError,
  audit,
  enqueueEvent,
  normalizePhone,
  randomToken,
  sha256Hex,
  uuidv7,
  withTransaction,
  type ActionContext,
  type Db,
  type DbOrTx,
  type FieldCipher,
} from "@repo/service-kit";
import { invitations, roleAssignments, users } from "../users/schema";
import { passwordResets, sessions } from "./schema";
import { signAccessToken, type SigningKeys } from "../../domain/keys";
import {
  assertPasswordPolicy,
  burnPasswordCheck,
  hashPassword,
  verifyPassword,
} from "../../domain/password";
import { generateTotpSecret, verifyTotp } from "../../domain/totp";

export const MAX_FAILED_SIGN_INS = 5;
export const LOCK_MINUTES = 15;
const INVITATION_HOURS = 72;
const RESET_HOURS = 24;

export interface AccountDeps {
  db: Db;
  keys: SigningKeys;
  mfaCipher: FieldCipher;
  issuer: string;
  audience: string;
  accessTtlSec: number;
  refreshTtlDays: number;
}

type UserRow = typeof users.$inferSelect;

/** Assignments in force now. Uses the database clock, the same clock that sets `berlaku_mulai` defaults. */
export const effectiveAssignments = (db: DbOrTx, userId: string, at?: Date) => {
  const now = at ?? sql`now()`;
  return db
    .select()
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.userId, userId),
        isNull(roleAssignments.revokedAt),
        lte(roleAssignments.effectiveFrom, now),
        or(
          isNull(roleAssignments.effectiveTo),
          gt(roleAssignments.effectiveTo, now),
        ),
      ),
    );
};

export const toMe = (
  user: UserRow,
  assignments: (typeof roleAssignments.$inferSelect)[],
): MeResponse => {
  const roles = [...new Set(assignments.map((a) => a.role))] as Role[];
  const hubIds = [
    ...new Set(assignments.map((a) => a.hubId).filter((h): h is string => !!h)),
  ];
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    status: user.status,
    roles,
    hubIds,
    assignments: assignments.map((a) => ({
      id: a.id,
      role: a.role,
      hubId: a.hubId,
      effectiveFrom: a.effectiveFrom.toISOString(),
      effectiveTo: a.effectiveTo?.toISOString() ?? null,
    })),
    memberId: user.memberProfileId,
    mfaEnabled: user.mfaEnabled,
  };
};

const findUserByIdentifier = async (db: DbOrTx, identifier: string) => {
  const value = identifier.trim();
  if (value.includes("@")) {
    const [u] = await db
      .select()
      .from(users)
      .where(eq(users.email, value.toLowerCase()));
    return u;
  }
  const phone = normalizePhone(value);
  if (!phone) return undefined;
  const [u] = await db.select().from(users).where(eq(users.phone, phone));
  return u;
};

export const getUserOrThrow = async (db: DbOrTx, userId: string) => {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u)
    throw new AppError("NOT_FOUND", { detail: "Pengguna tidak ditemukan" });
  return u;
};

const issueTokens = async (
  deps: AccountDeps,
  tx: DbOrTx,
  user: UserRow,
  opts: { mfa: boolean; familyId?: string; userAgent?: string },
): Promise<TokenResponse> => {
  const assignments = await effectiveAssignments(tx, user.id);
  const me = toMe(user, assignments);
  const staff = me.roles.some(isStaffRole);
  const { token: accessToken, expiresAt } = await signAccessToken(
    deps.keys,
    {
      sub: user.id,
      roles: me.roles,
      hubIds: me.hubIds,
      memberId: me.memberId,
      mfa: opts.mfa,
      tv: user.tokenVersion,
    },
    { issuer: deps.issuer, audience: deps.audience, ttlSec: deps.accessTtlSec },
  );
  const refreshToken = randomToken(32);
  const refreshExpiresAt = new Date(
    Date.now() + deps.refreshTtlDays * 86_400_000,
  );
  await tx.insert(sessions).values({
    id: uuidv7(),
    userId: user.id,
    familyId: opts.familyId ?? uuidv7(),
    tokenHash: sha256Hex(refreshToken),
    tokenVersion: user.tokenVersion,
    mfa: opts.mfa,
    expiresAt: refreshExpiresAt,
    userAgent: opts.userAgent?.slice(0, 300) ?? null,
  });
  return {
    accessToken,
    accessTokenExpiresAt: expiresAt.toISOString(),
    refreshToken,
    refreshTokenExpiresAt: refreshExpiresAt.toISOString(),
    mfaPending: staff && !opts.mfa,
    user: me,
  };
};

export const revokeAllSessions = (db: DbOrTx, userId: string) =>
  db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));

/** Invalidates every token of the user (role change, deactivation, password reset). */
export const bumpTokenVersion = async (db: DbOrTx, userId: string) => {
  await db
    .update(users)
    .set({
      tokenVersion: sql`${users.tokenVersion} + 1`,
      version: sql`${users.version} + 1`,
    })
    .where(eq(users.id, userId));
  await revokeAllSessions(db, userId);
};

export const signUpMember = async (
  deps: AccountDeps,
  ctx: ActionContext,
  input: {
    phone: string;
    email?: string;
    password: string;
    userAgent?: string;
  },
): Promise<TokenResponse> => {
  const phone = normalizePhone(input.phone);
  if (!phone) throw new AppError("INVALID_PHONE");
  const email = input.email?.trim().toLowerCase() ?? null;
  assertPasswordPolicy(input.password, { phone, email });
  const passwordHash = await hashPassword(input.password);

  return withTransaction(deps.db, async (tx) => {
    const [byPhone] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.phone, phone));
    if (byPhone) throw new AppError("PHONE_ALREADY_REGISTERED");
    if (email) {
      const [byEmail] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email));
      if (byEmail) throw new AppError("EMAIL_ALREADY_REGISTERED");
    }
    const userId = uuidv7();
    const [user] = await tx
      .insert(users)
      .values({
        id: userId,
        phone,
        email,
        passwordHash,
        status: "AKTIF",
        createdBy: userId,
      })
      .returning();
    await tx
      .insert(roleAssignments)
      .values({ userId, role: "MEMBER", hubId: null, assignedBy: userId });
    const actx = { ...ctx, actorUserId: userId, actorRole: "MEMBER" };
    await enqueueEvent(tx, actx, {
      type: "user.registered.v1",
      aggregateId: userId,
      data: { userId },
    });
    await audit(tx, actx, {
      action: "auth.sign_up",
      entity: "pengguna",
      entityId: userId,
    });
    return issueTokens(deps, tx, user!, {
      mfa: false,
      userAgent: input.userAgent,
    });
  });
};

const recordFailedSignIn = async (
  deps: AccountDeps,
  ctx: ActionContext,
  user: UserRow,
  reason: string,
) => {
  await withTransaction(deps.db, async (tx) => {
    const failed = user.failedSignIns + 1;
    const lock = failed >= MAX_FAILED_SIGN_INS;
    await tx
      .update(users)
      .set({
        failedSignIns: lock ? 0 : failed,
        ...(lock
          ? {
              status: "TERKUNCI" as const,
              lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000),
            }
          : {}),
      })
      .where(eq(users.id, user.id));
    await audit(
      tx,
      { ...ctx, actorUserId: user.id },
      {
        action: lock ? "auth.locked" : "auth.sign_in_failed",
        entity: "pengguna",
        entityId: user.id,
        reason,
      },
    );
  });
};

export const signIn = async (
  deps: AccountDeps,
  ctx: ActionContext,
  input: {
    identifier: string;
    password: string;
    totpCode?: string;
    userAgent?: string;
  },
): Promise<TokenResponse> => {
  let user = await findUserByIdentifier(deps.db, input.identifier);
  if (!user || !user.passwordHash) {
    await burnPasswordCheck(input.password);
    throw new AppError("INVALID_CREDENTIALS");
  }
  if (user.status === "NONAKTIF") throw new AppError("ACCOUNT_DISABLED");
  if (user.status === "DIUNDANG") throw new AppError("INVALID_CREDENTIALS");
  if (user.status === "TERKUNCI") {
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new AppError("ACCOUNT_LOCKED", {
        extra: { lockedUntil: user.lockedUntil.toISOString() },
      });
    }
    [user] = await deps.db
      .update(users)
      .set({ status: "AKTIF", lockedUntil: null, failedSignIns: 0 })
      .where(eq(users.id, user.id))
      .returning();
  }
  if (!(await verifyPassword(input.password, user!.passwordHash!))) {
    await recordFailedSignIn(deps, ctx, user!, "password");
    throw new AppError("INVALID_CREDENTIALS");
  }

  const assignments = await effectiveAssignments(deps.db, user!.id);
  const staff = assignments.some((a) => isStaffRole(a.role));
  let mfa = false;
  if (staff && user!.mfaEnabled) {
    if (!input.totpCode) throw new AppError("MFA_REQUIRED");
    const secret = deps.mfaCipher.decrypt(user!.totpSecretEnc!);
    if (!verifyTotp(secret, input.totpCode)) {
      await recordFailedSignIn(deps, ctx, user!, "totp");
      throw new AppError("INVALID_MFA_CODE");
    }
    mfa = true;
  }

  return withTransaction(deps.db, async (tx) => {
    const [fresh] = await tx
      .update(users)
      .set({ failedSignIns: 0, lastSignInAt: new Date() })
      .where(eq(users.id, user!.id))
      .returning();
    await audit(
      tx,
      { ...ctx, actorUserId: user!.id },
      { action: "auth.sign_in", entity: "pengguna", entityId: user!.id },
    );
    return issueTokens(deps, tx, fresh!, { mfa, userAgent: input.userAgent });
  });
};

export const refresh = async (
  deps: AccountDeps,
  refreshToken: string,
  userAgent?: string,
): Promise<TokenResponse> => {
  const outcome = await withTransaction(deps.db, async (tx) => {
    const [session] = await tx
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, sha256Hex(refreshToken)))
      .for("update");
    if (!session || session.revokedAt || session.expiresAt <= new Date())
      return { kind: "invalid" as const };
    if (session.rotatedAt) {
      // Reuse of an already-rotated token: assume theft and revoke the whole family.
      await tx
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(eq(sessions.familyId, session.familyId));
      return { kind: "invalid" as const };
    }
    const user = await getUserOrThrow(tx, session.userId);
    if (user.status !== "AKTIF" || user.tokenVersion !== session.tokenVersion) {
      await tx
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(eq(sessions.id, session.id));
      return { kind: "invalid" as const };
    }
    await tx
      .update(sessions)
      .set({ rotatedAt: new Date() })
      .where(eq(sessions.id, session.id));
    const tokens = await issueTokens(deps, tx, user, {
      mfa: session.mfa,
      familyId: session.familyId,
      userAgent,
    });
    return { kind: "ok" as const, tokens };
  });
  // Revocations above must commit, so the error is raised after the transaction.
  if (outcome.kind === "invalid") throw new AppError("INVALID_REFRESH_TOKEN");
  return outcome.tokens;
};

export const signOut = async (deps: AccountDeps, refreshToken: string) => {
  const [session] = await deps.db
    .select()
    .from(sessions)
    .where(eq(sessions.tokenHash, sha256Hex(refreshToken)));
  if (!session) return;
  await deps.db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.familyId, session.familyId));
};

export const enrollMfa = async (
  deps: AccountDeps,
  ctx: ActionContext,
  userId: string,
) => {
  const user = await getUserOrThrow(deps.db, userId);
  if (user.mfaEnabled) throw new AppError("MFA_ALREADY_ENABLED");
  const { secret, otpauthUrl } = generateTotpSecret(
    user.email ?? user.phone ?? user.id,
  );
  await withTransaction(deps.db, async (tx) => {
    await tx
      .update(users)
      .set({ totpSecretEnc: deps.mfaCipher.encrypt(secret) })
      .where(eq(users.id, userId));
    await audit(tx, ctx, {
      action: "auth.mfa_enroll_started",
      entity: "pengguna",
      entityId: userId,
    });
  });
  return { secret, otpauthUrl };
};

export const verifyMfa = async (
  deps: AccountDeps,
  ctx: ActionContext,
  userId: string,
  code: string,
  userAgent?: string,
): Promise<TokenResponse> => {
  const user = await getUserOrThrow(deps.db, userId);
  if (user.mfaEnabled) throw new AppError("MFA_ALREADY_ENABLED");
  if (!user.totpSecretEnc) throw new AppError("MFA_ENROLLMENT_REQUIRED");
  if (!verifyTotp(deps.mfaCipher.decrypt(user.totpSecretEnc), code))
    throw new AppError("INVALID_MFA_CODE");
  return withTransaction(deps.db, async (tx) => {
    const [updated] = await tx
      .update(users)
      .set({ mfaEnabled: true })
      .where(eq(users.id, userId))
      .returning();
    await revokeAllSessions(tx, userId);
    await audit(tx, ctx, {
      action: "auth.mfa_enabled",
      entity: "pengguna",
      entityId: userId,
    });
    return issueTokens(deps, tx, updated!, { mfa: true, userAgent });
  });
};

export const createInvitationToken = async (
  tx: DbOrTx,
  input: {
    userId: string;
    role: Role;
    hubId: string | null;
    createdBy: string | null;
  },
) => {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + INVITATION_HOURS * 3_600_000);
  const [inv] = await tx
    .insert(invitations)
    .values({
      userId: input.userId,
      role: input.role,
      hubId: input.hubId,
      tokenHash: sha256Hex(token),
      expiresAt,
      createdBy: input.createdBy,
    })
    .returning();
  return { invitationId: inv!.id, token, expiresAt };
};

export const acceptInvitation = async (
  deps: AccountDeps,
  ctx: ActionContext,
  token: string,
  password: string,
) => {
  const [inv] = await deps.db
    .select()
    .from(invitations)
    .where(eq(invitations.tokenHash, sha256Hex(token)));
  if (!inv || inv.acceptedAt || inv.expiresAt <= new Date())
    throw new AppError("INVITATION_INVALID");
  const user = await getUserOrThrow(deps.db, inv.userId);
  assertPasswordPolicy(password, { phone: user.phone, email: user.email });
  const passwordHash = await hashPassword(password);
  await withTransaction(deps.db, async (tx) => {
    const accepted = await tx
      .update(invitations)
      .set({ acceptedAt: new Date() })
      .where(and(eq(invitations.id, inv.id), isNull(invitations.acceptedAt)))
      .returning({ id: invitations.id });
    if (accepted.length === 0) throw new AppError("INVITATION_INVALID");
    await tx
      .update(users)
      .set({ passwordHash, status: "AKTIF" })
      .where(eq(users.id, user.id));
    const actx = { ...ctx, actorUserId: user.id };
    await enqueueEvent(tx, actx, {
      type: "user.activated.v1",
      aggregateId: user.id,
      data: { userId: user.id },
    });
    await audit(tx, actx, {
      action: "auth.invitation_accepted",
      entity: "pengguna",
      entityId: user.id,
    });
  });
  return { userId: user.id };
};

export const createPasswordResetToken = async (
  deps: AccountDeps,
  ctx: ActionContext,
  userId: string,
) => {
  await getUserOrThrow(deps.db, userId);
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + RESET_HOURS * 3_600_000);
  await withTransaction(deps.db, async (tx) => {
    await tx.insert(passwordResets).values({
      userId,
      tokenHash: sha256Hex(token),
      expiresAt,
      createdBy: ctx.actorUserId,
    });
    await audit(tx, ctx, {
      action: "auth.reset_link_created",
      entity: "pengguna",
      entityId: userId,
    });
  });
  return { token, expiresAt: expiresAt.toISOString() };
};

export const resetPassword = async (
  deps: AccountDeps,
  ctx: ActionContext,
  token: string,
  newPassword: string,
) => {
  const [reset] = await deps.db
    .select()
    .from(passwordResets)
    .where(eq(passwordResets.tokenHash, sha256Hex(token)));
  if (!reset || reset.usedAt || reset.expiresAt <= new Date())
    throw new AppError("INVITATION_INVALID");
  const user = await getUserOrThrow(deps.db, reset.userId);
  if (user.status === "NONAKTIF") throw new AppError("ACCOUNT_DISABLED");
  assertPasswordPolicy(newPassword, { phone: user.phone, email: user.email });
  const passwordHash = await hashPassword(newPassword);
  await withTransaction(deps.db, async (tx) => {
    const used = await tx
      .update(passwordResets)
      .set({ usedAt: new Date() })
      .where(
        and(eq(passwordResets.id, reset.id), isNull(passwordResets.usedAt)),
      )
      .returning({ id: passwordResets.id });
    if (used.length === 0) throw new AppError("INVITATION_INVALID");
    await tx
      .update(users)
      .set({
        passwordHash,
        status: "AKTIF",
        lockedUntil: null,
        failedSignIns: 0,
      })
      .where(eq(users.id, user.id));
    await bumpTokenVersion(tx, user.id);
    await audit(
      tx,
      { ...ctx, actorUserId: user.id },
      { action: "auth.password_reset", entity: "pengguna", entityId: user.id },
    );
  });
};
