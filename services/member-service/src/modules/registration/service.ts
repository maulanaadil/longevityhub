import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  ne,
  or,
  sql,
} from "drizzle-orm";
import type {
  RegisterProfileRequest,
  RegistrationQueueQuery,
  VerifyRegistrationRequest,
} from "@repo/contracts";
import {
  addBusinessDays,
  AppError,
  hubScope,
  isUniqueViolation,
  withTransaction,
  type ActionContext,
  type Principal,
} from "@repo/service-kit";
import { hubRefs } from "../../db/schema";
import { profiles, registrationDocuments } from "./schema";
import { screenings } from "../screening/schema";
import { nextMemberNumber } from "../../domain/member-number";
import {
  assertSameHub,
  cursorOffset,
  documentsComplete,
  getHub,
  getProfile,
  latestDocuments,
  likePattern,
  profileView,
  recordAudit,
  withoutClinicalNotes,
  type MemberDeps,
} from "../../shared/data";
import { withDocumentUrls } from "./documents";
import { findHub } from "../../shared/hubs";

/** Phone comes from the identity account so the member never types it twice (best effort). */
const identityPhone = async (
  deps: MemberDeps,
  userId: string,
  requestId?: string,
) => {
  if (!deps.identity) return null;
  try {
    const user = await deps.identity.client<{ phone: string | null }>(
      `${deps.identity.baseUrl}/internal/users/${userId}`,
      { requestId },
    );
    return user.phone;
  } catch (err) {
    deps.logger.warn({ err }, "identity phone lookup failed");
    return null;
  }
};

export const register = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  input: RegisterProfileRequest,
) => {
  const hub = await findHub(deps, input.hubId);
  if (!hub || hub.status !== "AKTIF") throw new AppError("HUB_NOT_FOUND");
  const phone = await identityPhone(deps, userId, ctx.requestId);
  return withTransaction(deps.db, async (tx) => {
    const [created] = await tx
      .insert(profiles)
      .values({ userId, phone, ...input })
      .onConflictDoNothing({ target: profiles.userId })
      .returning();
    if (!created) throw new AppError("REGISTRATION_ALREADY_EXISTS");
    await recordAudit(tx, ctx, {
      action: "registration.created",
      entity: "profil_member",
      entityId: created.id,
      hubId: created.hubId,
    });
    return profileView(tx, created);
  });
};

export const getMine = async (deps: MemberDeps, userId: string) => {
  const [p] = await deps.db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId));
  if (!p)
    throw new AppError("REGISTRATION_NOT_FOUND", {
      detail: "Data pendaftaran belum dikirim",
    });
  return profileView(deps.db, p);
};

const phoneDigits = (q: string) => {
  const digits = q.replace(/\D/g, "");
  return digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
};

export const listQueue = async (
  deps: MemberDeps,
  actor: Principal,
  q: RegistrationQueueQuery,
) => {
  const scope = hubScope(actor);
  const empty = {
    items: [],
    nextCursor: null,
    counts: { SEMUA: 0, MENUNGGU_VERIFIKASI: 0, TERVERIFIKASI: 0, DITOLAK: 0 },
  };
  if (scope && !scope.length) return empty;
  if (q.hubId && scope && !scope.includes(q.hubId)) return empty;
  const offset = cursorOffset(q.cursor);
  const registeredOn = sql`(${profiles.createdAt} at time zone coalesce(${hubRefs.timezone}, 'Asia/Jakarta'))::date`;
  const digits = q.q ? phoneDigits(q.q) : "";
  const filters = and(
    scope ? inArray(profiles.hubId, scope) : undefined,
    q.hubId ? eq(profiles.hubId, q.hubId) : undefined,
    q.q
      ? or(
          ilike(profiles.fullName, likePattern(q.q)),
          ilike(profiles.memberNumber, likePattern(q.q)),
          digits.length >= 4
            ? ilike(profiles.phone, likePattern(digits))
            : undefined,
        )
      : undefined,
    q.from ? sql`${registeredOn} >= ${q.from}::date` : undefined,
    q.to ? sql`${registeredOn} <= ${q.to}::date` : undefined,
  );

  const [rows, totals] = await Promise.all([
    deps.db
      .select({ p: profiles, hubName: hubRefs.name })
      .from(profiles)
      .leftJoin(hubRefs, eq(hubRefs.hubId, profiles.hubId))
      .where(and(filters, q.status ? eq(profiles.status, q.status) : undefined))
      .orderBy(
        q.sort === "NAMA"
          ? asc(sql`lower(${profiles.fullName})`)
          : q.sort
            ? (q.sort === "TERBARU" ? desc : asc)(profiles.createdAt)
            : q.status === "MENUNGGU_VERIFIKASI"
              ? asc(
                  sql`coalesce(${profiles.reappliedAt}, ${profiles.createdAt})`,
                )
              : q.status
                ? desc(profiles.updatedAt)
                : desc(profiles.createdAt),
        asc(profiles.id),
      )
      .limit(q.limit + 1)
      .offset(offset),
    deps.db
      .select({ status: profiles.status, total: count() })
      .from(profiles)
      .leftJoin(hubRefs, eq(hubRefs.hubId, profiles.hubId))
      .where(filters)
      .groupBy(profiles.status),
  ]);
  const page = rows.slice(0, q.limit);
  const uploaded = page.length
    ? await deps.db
        .selectDistinct({
          profileId: registrationDocuments.profileId,
          type: registrationDocuments.type,
        })
        .from(registrationDocuments)
        .where(
          and(
            inArray(
              registrationDocuments.profileId,
              page.map(({ p }) => p.id),
            ),
            isNotNull(registrationDocuments.uploadedAt),
          ),
        )
    : [];
  const counts = { ...empty.counts };
  for (const { status, total } of totals) {
    counts[status] = total;
    counts.SEMUA += total;
  }
  return {
    items: page.map(({ p, hubName }) => ({
      profileId: p.id,
      fullName: p.fullName,
      hubId: p.hubId,
      hubName,
      status: p.status,
      memberNumber: p.memberNumber,
      phone: p.phone,
      documentsComplete: documentsComplete(
        uploaded.filter((d) => d.profileId === p.id),
      ),
      reappliedAt: p.reappliedAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
    })),
    nextCursor: rows.length > q.limit ? String(offset + q.limit) : null,
    counts,
  };
};

export const getForStaff = async (
  deps: MemberDeps,
  actor: Principal,
  profileId: string,
) => {
  const p = await getProfile(deps.db, profileId);
  assertSameHub(actor, p.hubId, "REGISTRATION_NOT_FOUND");
  const view = await profileView(deps.db, p, { fullNik: true });
  return withDocumentUrls(deps, deps.db, withoutClinicalNotes(view));
};

/**
 * After reviewing the motivation video and identifying the KTP, issues the Member ID and opens the first screening.
 * Idempotent: verifying an already verified member returns the same Member ID. One NIK belongs to one member.
 */
export const verify = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  profileId: string,
  input: VerifyRegistrationRequest,
) =>
  withTransaction(deps.db, async (tx) => {
    const p = await getProfile(tx, profileId, { lock: true });
    assertSameHub(actor, p.hubId, "REGISTRATION_NOT_FOUND");
    if (p.status === "TERVERIFIKASI")
      return withDocumentUrls(
        deps,
        tx,
        withoutClinicalNotes(await profileView(tx, p, { fullNik: true })),
      );
    if (p.status !== "MENUNGGU_VERIFIKASI")
      throw new AppError("INVALID_STATUS_TRANSITION", {
        extra: { status: p.status },
      });
    if (p.userId === actor.userId)
      throw new AppError("SELF_APPROVAL_FORBIDDEN");
    if (!documentsComplete(await latestDocuments(tx, p.id)))
      throw new AppError("DOCUMENTS_REQUIRED");
    const [sameNik] = await tx
      .select({ id: profiles.id })
      .from(profiles)
      .where(and(eq(profiles.nik, input.nik), ne(profiles.id, p.id)));
    if (sameNik) throw new AppError("NIK_ALREADY_REGISTERED");
    const hub = await getHub(tx, p.hubId);
    if (!hub) throw new AppError("HUB_NOT_FOUND");

    const now = new Date();
    const memberNumber = await nextMemberNumber(
      tx,
      hub.code,
      hub.timezone,
      now,
    );
    const [verified] = await tx
      .update(profiles)
      .set({
        status: "TERVERIFIKASI",
        memberNumber,
        nik: input.nik,
        motivationNote: input.motivationNote,
        verifiedAt: now,
        verifiedBy: actor.userId,
      })
      .where(eq(profiles.id, p.id))
      .returning()
      .catch((err: unknown) => {
        // Two verifications with the same NIK can both pass the check above; the index decides.
        if (isUniqueViolation(err, "profil_member_nik_uq"))
          throw new AppError("NIK_ALREADY_REGISTERED");
        throw err;
      });
    const dueAt = addBusinessDays(
      now,
      deps.screeningSlaDays,
      hub.timezone,
      deps.calendar,
    );
    await tx
      .insert(screenings)
      .values({ profileId: p.id, hubId: p.hubId, dueAt });

    await recordAudit(tx, ctx, {
      action: "registration.verified",
      entity: "profil_member",
      entityId: p.id,
      hubId: p.hubId,
      before: { status: p.status },
      after: {
        status: "TERVERIFIKASI",
        memberNumber,
        screeningDueAt: dueAt.toISOString(),
      },
    });
    return withDocumentUrls(
      deps,
      tx,
      withoutClinicalNotes(await profileView(tx, verified!, { fullNik: true })),
    );
  });

export const reject = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  profileId: string,
  reason: string,
) =>
  withTransaction(deps.db, async (tx) => {
    const p = await getProfile(tx, profileId, { lock: true });
    assertSameHub(actor, p.hubId, "REGISTRATION_NOT_FOUND");
    if (p.status !== "MENUNGGU_VERIFIKASI")
      throw new AppError("INVALID_STATUS_TRANSITION", {
        extra: { status: p.status },
      });
    const [rejected] = await tx
      .update(profiles)
      .set({
        status: "DITOLAK",
        rejectionReason: reason,
        verifiedBy: actor.userId,
      })
      .where(eq(profiles.id, p.id))
      .returning();
    await recordAudit(tx, ctx, {
      action: "registration.rejected",
      entity: "profil_member",
      entityId: p.id,
      hubId: p.hubId,
      before: { status: p.status },
      after: { status: "DITOLAK" },
      reason,
    });
    return withDocumentUrls(
      deps,
      tx,
      await profileView(tx, rejected!, { fullNik: true }),
    );
  });

/** A rejected Calon Member may re-apply at any time; Admin Hub reviews the same profile again. */
export const reapply = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
) =>
  withTransaction(deps.db, async (tx) => {
    const [p] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    if (!p) throw new AppError("REGISTRATION_NOT_FOUND");
    if (p.status !== "DITOLAK")
      throw new AppError("INVALID_STATUS_TRANSITION", {
        extra: { status: p.status },
      });
    const [reapplied] = await tx
      .update(profiles)
      .set({ status: "MENUNGGU_VERIFIKASI", reappliedAt: new Date() })
      .where(eq(profiles.id, p.id))
      .returning();
    await recordAudit(tx, ctx, {
      action: "registration.reapplied",
      entity: "profil_member",
      entityId: p.id,
      hubId: p.hubId,
      before: { status: p.status },
      after: { status: "MENUNGGU_VERIFIKASI" },
    });
    return profileView(tx, reapplied!);
  });
