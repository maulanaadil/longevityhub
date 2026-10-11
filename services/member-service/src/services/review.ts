import { and, asc, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import {
  SECTION_SCHEMAS,
  type EditableSection,
  type RegistrationSection,
  type RegistrationStatus,
} from "@repo/contracts";
import {
  AppError,
  audit,
  enqueueEvent,
  hasAnyRole,
  hubScope,
  uuidv7,
  withTransaction,
  type ActionContext,
  type DbOrTx,
  type Principal,
} from "@repo/service-kit";
import {
  consentTexts,
  consents,
  contactLogs,
  corrections,
  documents,
  duplicateCandidates,
  profiles,
  reviews,
} from "../db/schema";
import { nextMemberNumber } from "../domain/member-number";
import { normalizeIdentityNumber, normalizeName } from "../domain/normalize";
import { unmetRequirements } from "../domain/requirements";
import { applySection } from "./registration";
import {
  activeRuleSet,
  buildRegistrationView,
  getHub,
  getProfile,
  loadSnapshot,
  syncGaps,
  type MemberDeps,
  type ProfileRow,
} from "./data";

const canSeeIdentity = (p: Principal) =>
  hasAnyRole(p, ["ADMIN_CRM", "HUB_LEAD"]);

/** Staff may only act on profiles of their own hubs (X-R01). Unknown → 404 to avoid leaking existence. */
export const assertStaffAccess = (actor: Principal, profile: ProfileRow) => {
  const scope = hubScope(actor);
  if (scope && (!profile.hubId || !scope.includes(profile.hubId)))
    throw new AppError("REGISTRATION_NOT_FOUND");
};

const loadForStaff = async (
  tx: DbOrTx,
  actor: Principal,
  profileId: string,
  opts: { lock?: boolean } = {},
) => {
  const p = await getProfile(tx, profileId, opts);
  assertStaffAccess(actor, p);
  return p;
};

const assertUnderReview = (p: ProfileRow) => {
  if (p.status !== "MENUNGGU_REVIEW")
    throw new AppError("INVALID_STATUS_TRANSITION", {
      extra: { status: p.status },
    });
};

/** Reviewer must have claimed the registration; a HUB_LEAD may act on any registration in their hub. */
const assertReviewer = (actor: Principal, p: ProfileRow) => {
  if (p.reviewerId === actor.userId || actor.roles.includes("HUB_LEAD")) return;
  throw new AppError("REVIEW_NOT_CLAIMED");
};

const currentReview = async (tx: DbOrTx, p: ProfileRow) => {
  const [r] = await tx
    .select()
    .from(reviews)
    .where(and(eq(reviews.profileId, p.id), eq(reviews.round, p.reviewRound)));
  return r;
};

export const listQueue = async (
  deps: MemberDeps,
  actor: Principal,
  q: {
    status?: RegistrationStatus;
    hubId?: string;
    overdue?: boolean;
    cursor?: string;
    limit: number;
  },
) => {
  const scope = hubScope(actor);
  if (q.hubId && scope && !scope.includes(q.hubId))
    throw new AppError("FORBIDDEN");
  const hubFilter = q.hubId ? [q.hubId] : scope;
  const offset = q.cursor ? Number.parseInt(q.cursor, 10) || 0 : 0;
  const rows = await deps.db
    .select()
    .from(profiles)
    .where(
      and(
        eq(profiles.status, q.status ?? "MENUNGGU_REVIEW"),
        isNull(profiles.archivedAt),
        hubFilter
          ? inArray(profiles.hubId, hubFilter.length ? hubFilter : [uuidv7()])
          : undefined,
        q.overdue ? lt(profiles.reviewDueAt, new Date()) : undefined,
      ),
    )
    .orderBy(asc(profiles.submittedAt), asc(profiles.id))
    .limit(q.limit + 1)
    .offset(offset);
  const page = rows.slice(0, q.limit);
  const dupCounts = page.length
    ? await deps.db
        .select({
          profileId: duplicateCandidates.profileId,
          n: sql<number>`count(*)::int`,
        })
        .from(duplicateCandidates)
        .where(
          and(
            inArray(
              duplicateCandidates.profileId,
              page.map((p) => p.id),
            ),
            eq(duplicateCandidates.status, "PERLU_REVIEW"),
          ),
        )
        .groupBy(duplicateCandidates.profileId)
    : [];
  const now = Date.now();
  return {
    items: page.map((p) => ({
      profileId: p.id,
      fullName: p.fullName,
      hubId: p.hubId,
      status: p.status,
      submittedAt: p.submittedAt?.toISOString() ?? null,
      reviewDueAt: p.reviewDueAt?.toISOString() ?? null,
      overdue: !!p.reviewDueAt && p.reviewDueAt.getTime() < now,
      reviewerId: p.reviewerId,
      openDuplicates: dupCounts.find((d) => d.profileId === p.id)?.n ?? 0,
      round: p.reviewRound,
    })),
    nextCursor: rows.length > q.limit ? String(offset + q.limit) : null,
  };
};

export const staffRegistrationView = async (
  deps: MemberDeps,
  actor: Principal,
  profileId: string,
) => {
  const p = await loadForStaff(deps.db, actor, profileId);
  const view = await buildRegistrationView(deps.db, p);
  const rounds = await deps.db
    .select()
    .from(reviews)
    .where(eq(reviews.profileId, p.id))
    .orderBy(asc(reviews.round));
  const dups = await deps.db
    .select({ d: duplicateCandidates, m: profiles })
    .from(duplicateCandidates)
    .innerJoin(profiles, eq(duplicateCandidates.matchedProfileId, profiles.id))
    .where(eq(duplicateCandidates.profileId, p.id));
  const scope = hubScope(actor);
  return {
    ...view,
    identityNumber:
      canSeeIdentity(actor) && p.identityNumberEnc
        ? deps.cipher.decrypt(p.identityNumberEnc)
        : null,
    reviews: rounds.map((r) => ({
      id: r.id,
      round: r.round,
      reviewerId: r.reviewerId,
      result: r.result,
      notes: r.notes,
      reason: r.reason,
      startedAt: r.startedAt?.toISOString() ?? null,
      finishedAt: r.finishedAt?.toISOString() ?? null,
    })),
    duplicates: dups.map(({ d, m }) => ({
      id: d.id,
      profileId: d.profileId,
      matchedProfileId: d.matchedProfileId,
      matchType: d.matchType,
      score: d.score,
      status: d.status,
      reason: d.reason,
      // Other-hub profiles are shown as a summary only.
      matchedProfile: {
        fullName:
          !scope || (m.hubId && scope.includes(m.hubId)) ? m.fullName : null,
        memberNumber: m.memberNumber,
        status: m.status,
        hubId: m.hubId,
      },
    })),
    currentRound: p.reviewRound,
    reviewerId: p.reviewerId,
  };
};

const finishAction = async (
  deps: MemberDeps,
  profileId: string,
  actor: Principal,
) => staffRegistrationView(deps, actor, profileId);

export const claimReview = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  profileId: string,
) => {
  await withTransaction(deps.db, async (tx) => {
    const p = await loadForStaff(tx, actor, profileId, { lock: true });
    assertUnderReview(p);
    if (
      p.reviewerId &&
      p.reviewerId !== actor.userId &&
      !actor.roles.includes("HUB_LEAD")
    ) {
      throw new AppError("CONFLICT", {
        detail: "Pendaftaran sudah ditinjau petugas lain",
      });
    }
    const [updated] = await tx
      .update(profiles)
      .set({
        reviewerId: actor.userId,
        version: p.version + 1,
        updatedBy: actor.userId,
      })
      .where(eq(profiles.id, p.id))
      .returning();
    await tx
      .update(reviews)
      .set({
        reviewerId: actor.userId,
        startedAt: sql`coalesce(${reviews.startedAt}, now())`,
      })
      .where(
        and(eq(reviews.profileId, p.id), eq(reviews.round, p.reviewRound)),
      );
    await audit(tx, ctx, {
      action: "review.claimed",
      entity: "profil_member",
      entityId: p.id,
      hubId: p.hubId,
      before: { reviewerId: p.reviewerId },
      after: { reviewerId: actor.userId },
    });
    await syncGaps(tx, updated!);
  });
  return finishAction(deps, profileId, actor);
};

export const logContact = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  profileId: string,
  input: {
    channel: "TELEPON" | "WHATSAPP" | "TATAP_MUKA" | "EMAIL" | "LAINNYA";
    outcome: string;
    notes?: string;
    contactVerified: boolean;
  },
) => {
  await withTransaction(deps.db, async (tx) => {
    const p = await loadForStaff(tx, actor, profileId, { lock: true });
    if (p.status === "DITOLAK") throw new AppError("INVALID_STATUS_TRANSITION");
    if (input.contactVerified) {
      assertUnderReview(p);
      assertReviewer(actor, p);
    }
    const [log] = await tx
      .insert(contactLogs)
      .values({
        profileId: p.id,
        channel: input.channel,
        outcome: input.outcome,
        notes: input.notes ?? null,
        contactVerified: input.contactVerified,
        performedBy: actor.userId,
        createdBy: actor.userId,
      })
      .returning();
    let updated = p;
    if (input.contactVerified) {
      [updated] = (await tx
        .update(profiles)
        .set({
          phoneVerifiedAt: new Date(),
          phoneVerifiedBy: actor.userId,
          version: p.version + 1,
        })
        .where(eq(profiles.id, p.id))
        .returning()) as [ProfileRow];
    }
    await audit(tx, ctx, {
      action: input.contactVerified
        ? "review.contact_verified"
        : "review.contact_logged",
      entity: "log_kontak",
      entityId: log!.id,
      hubId: p.hubId,
      after: {
        channel: input.channel,
        outcome: input.outcome,
        contactVerified: input.contactVerified,
      },
    });
    await syncGaps(tx, updated);
  });
  return finishAction(deps, profileId, actor);
};

export const recordAdminCheck = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  profileId: string,
  check: "identity" | "teach-back",
  notes?: string,
) => {
  await withTransaction(deps.db, async (tx) => {
    const p = await loadForStaff(tx, actor, profileId, { lock: true });
    assertUnderReview(p);
    assertReviewer(actor, p);
    const now = new Date();
    const patch =
      check === "identity"
        ? { identityCheckedAt: now, identityCheckedBy: actor.userId }
        : { teachBackAt: now, teachBackBy: actor.userId };
    const [updated] = await tx
      .update(profiles)
      .set({ ...patch, version: p.version + 1 })
      .where(eq(profiles.id, p.id))
      .returning();
    if (check === "teach-back") {
      // Mark the current rights & obligations consent as confirmed by teach-back (M2-R03).
      await tx
        .update(consents)
        .set({ teachBackConfirmed: true, teachBackBy: actor.userId })
        .where(
          and(
            eq(consents.profileId, p.id),
            isNull(consents.withdrawnAt),
            eq(consents.decision, "SETUJU"),
            inArray(
              consents.consentTextId,
              tx
                .select({ id: consentTexts.id })
                .from(consentTexts)
                .where(eq(consentTexts.type, "HAK_KEWAJIBAN")),
            ),
          ),
        );
    }
    await audit(tx, ctx, {
      action:
        check === "identity"
          ? "review.identity_checked"
          : "review.teach_back_confirmed",
      entity: "profil_member",
      entityId: p.id,
      hubId: p.hubId,
      reason: notes ?? null,
    });
    await syncGaps(tx, updated!);
  });
  return finishAction(deps, profileId, actor);
};

export const requestFixes = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  profileId: string,
  notes: Partial<Record<RegistrationSection, string>>,
) => {
  await withTransaction(deps.db, async (tx) => {
    const p = await loadForStaff(tx, actor, profileId, { lock: true });
    assertUnderReview(p);
    assertReviewer(actor, p);
    const now = new Date();
    const [updated] = await tx
      .update(profiles)
      .set({
        status: "PERLU_PERBAIKAN",
        fixNotes: notes as Record<string, string>,
        fixRequestedAt: now,
        reviewDueAt: null,
        version: p.version + 1,
        updatedBy: actor.userId,
      })
      .where(eq(profiles.id, p.id))
      .returning();
    await tx
      .update(reviews)
      .set({
        result: "PERLU_PERBAIKAN",
        notes: notes as Record<string, string>,
        finishedAt: now,
        reviewerId: actor.userId,
      })
      .where(
        and(eq(reviews.profileId, p.id), eq(reviews.round, p.reviewRound)),
      );
    await enqueueEvent(tx, ctx, {
      type: "registration.fixes_requested.v1",
      aggregateId: p.id,
      hubId: p.hubId,
      data: {
        profileId: p.id,
        round: p.reviewRound,
        sections: Object.keys(notes) as RegistrationSection[],
      },
    });
    await audit(tx, ctx, {
      action: "review.fixes_requested",
      entity: "profil_member",
      entityId: p.id,
      hubId: p.hubId,
      before: { status: p.status },
      after: { status: "PERLU_PERBAIKAN", notes },
    });
    await syncGaps(tx, updated!);
  });
  return finishAction(deps, profileId, actor);
};

/** Approves the registration and issues the Member ID (idempotent, concurrency-safe). */
export const approve = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  profileId: string,
) => {
  return withTransaction(deps.db, async (tx) => {
    const p = await loadForStaff(tx, actor, profileId, { lock: true });
    if (p.status === "TERVERIFIKASI" && p.memberNumber) {
      return {
        profileId: p.id,
        memberNumber: p.memberNumber,
        status: "TERVERIFIKASI" as const,
      };
    }
    assertUnderReview(p);
    assertReviewer(actor, p);
    if (p.userId && p.userId === actor.userId)
      throw new AppError("SELF_APPROVAL_FORBIDDEN");

    const { rules } = await activeRuleSet(tx);
    const unmet = unmetRequirements(rules, await loadSnapshot(tx, p));
    if (unmet.length) {
      await syncGaps(tx, p);
      throw new AppError("REQUIREMENTS_NOT_MET", {
        extra: {
          gaps: unmet.map((r) => ({
            code: r.code,
            side: r.side,
            description: r.description,
          })),
        },
      });
    }
    const hub = await getHub(tx, p.hubId);
    if (!hub) throw new AppError("HUB_NOT_FOUND");
    const now = new Date();
    // A returning person keeps their Member ID; new people get the next number.
    const memberNumber =
      p.memberNumber ??
      (await nextMemberNumber(tx, hub.code, hub.timezone, now));
    const [updated] = await tx
      .update(profiles)
      .set({
        status: "TERVERIFIKASI",
        memberNumber,
        verifiedAt: now,
        verifiedBy: actor.userId,
        reviewDueAt: null,
        fixNotes: null,
        version: p.version + 1,
        updatedBy: actor.userId,
      })
      .where(eq(profiles.id, p.id))
      .returning();
    await tx
      .update(reviews)
      .set({ result: "DISETUJUI", finishedAt: now, reviewerId: actor.userId })
      .where(
        and(eq(reviews.profileId, p.id), eq(reviews.round, p.reviewRound)),
      );
    await enqueueEvent(tx, ctx, {
      type: "member.verified.v1",
      aggregateId: p.id,
      aggregateVersion: updated!.version,
      hubId: p.hubId,
      data: { memberId: p.id, memberNumber, hubId: p.hubId!, userId: p.userId },
    });
    await audit(tx, ctx, {
      action: "review.approved",
      entity: "profil_member",
      entityId: p.id,
      hubId: p.hubId,
      before: { status: p.status, memberNumber: p.memberNumber },
      after: { status: "TERVERIFIKASI", memberNumber },
    });
    await syncGaps(tx, updated!);
    return { profileId: p.id, memberNumber, status: "TERVERIFIKASI" as const };
  });
};

const rejectProfile = async (
  tx: DbOrTx,
  ctx: ActionContext,
  actor: Principal,
  p: ProfileRow,
  reason: string,
  reasonCode: "DITOLAK_REVIEW" | "DUPLIKAT",
  extra: Partial<typeof profiles.$inferInsert> = {},
) => {
  const now = new Date();
  const [updated] = await tx
    .update(profiles)
    .set({
      status: "DITOLAK",
      reviewDueAt: null,
      version: p.version + 1,
      updatedBy: actor.userId,
      ...extra,
    })
    .where(eq(profiles.id, p.id))
    .returning();
  await tx
    .update(reviews)
    .set({
      result: "DITOLAK",
      reason,
      finishedAt: now,
      reviewerId: actor.userId,
    })
    .where(and(eq(reviews.profileId, p.id), eq(reviews.round, p.reviewRound)));
  await enqueueEvent(tx, ctx, {
    type: "registration.rejected.v1",
    aggregateId: p.id,
    hubId: p.hubId,
    data: {
      profileId: p.id,
      userId: p.userId,
      round: p.reviewRound,
      reasonCode,
    },
  });
  await audit(tx, ctx, {
    action:
      reasonCode === "DUPLIKAT"
        ? "review.rejected_duplicate"
        : "review.rejected",
    entity: "profil_member",
    entityId: p.id,
    hubId: p.hubId,
    before: { status: p.status },
    after: { status: "DITOLAK" },
    reason,
  });
  await syncGaps(tx, updated!);
};

export const reject = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  profileId: string,
  reason: string,
) => {
  await withTransaction(deps.db, async (tx) => {
    const p = await loadForStaff(tx, actor, profileId, { lock: true });
    assertUnderReview(p);
    assertReviewer(actor, p);
    await rejectProfile(tx, ctx, actor, p, reason, "DITOLAK_REVIEW");
  });
  return finishAction(deps, profileId, actor);
};

export const listDuplicates = async (
  deps: MemberDeps,
  actor: Principal,
  status: "PERLU_REVIEW" | "BUKAN_DUPLIKAT" | "GUNAKAN_PROFIL_LAMA",
) => {
  const scope = hubScope(actor);
  const rows = await deps.db
    .select({ d: duplicateCandidates, p: profiles })
    .from(duplicateCandidates)
    .innerJoin(profiles, eq(duplicateCandidates.profileId, profiles.id))
    .where(
      and(
        eq(duplicateCandidates.status, status),
        scope
          ? inArray(profiles.hubId, scope.length ? scope : [uuidv7()])
          : undefined,
      ),
    )
    .orderBy(desc(duplicateCandidates.createdAt));
  return rows.map(({ d }) => ({
    id: d.id,
    profileId: d.profileId,
    matchedProfileId: d.matchedProfileId,
    matchType: d.matchType,
    score: d.score,
    status: d.status,
    reason: d.reason,
    matchedProfile: null,
  }));
};

/**
 * BUKAN_DUPLIKAT: different people (e.g. shared family phone) — recorded with a reason.
 * GUNAKAN_PROFIL_LAMA: same person. If the old profile has no account, the new account is linked to it;
 * otherwise the new registration is closed as a duplicate (the person keeps using the old account).
 */
export const resolveDuplicate = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  candidateId: string,
  input: {
    resolution: "BUKAN_DUPLIKAT" | "GUNAKAN_PROFIL_LAMA";
    reason: string;
  },
) =>
  withTransaction(deps.db, async (tx) => {
    const [cand] = await tx
      .select()
      .from(duplicateCandidates)
      .where(eq(duplicateCandidates.id, candidateId))
      .for("update");
    if (!cand) throw new AppError("NOT_FOUND");
    const p = await loadForStaff(tx, actor, cand.profileId, { lock: true });
    if (cand.status !== "PERLU_REVIEW")
      throw new AppError("DUPLICATE_ALREADY_RESOLVED");
    const now = new Date();
    await tx
      .update(duplicateCandidates)
      .set({
        status: input.resolution,
        reason: input.reason,
        decidedBy: actor.userId,
        decidedAt: now,
        updatedBy: actor.userId,
      })
      .where(eq(duplicateCandidates.id, cand.id));
    await audit(tx, ctx, {
      action: `duplicate.${input.resolution.toLowerCase()}`,
      entity: "kandidat_duplikat",
      entityId: cand.id,
      hubId: p.hubId,
      reason: input.reason,
    });

    if (input.resolution === "GUNAKAN_PROFIL_LAMA") {
      const old = await getProfile(tx, cand.matchedProfileId, { lock: true });
      // close every other open candidate of this registration
      await tx
        .update(duplicateCandidates)
        .set({
          status: "GUNAKAN_PROFIL_LAMA",
          reason: input.reason,
          decidedBy: actor.userId,
          decidedAt: now,
        })
        .where(
          and(
            eq(duplicateCandidates.profileId, p.id),
            eq(duplicateCandidates.status, "PERLU_REVIEW"),
          ),
        );
      if (!old.userId && p.userId) {
        await tx
          .update(profiles)
          .set({ userId: null })
          .where(eq(profiles.id, p.id));
        await tx
          .update(profiles)
          .set({ userId: p.userId, version: old.version + 1 })
          .where(eq(profiles.id, old.id));
        await enqueueEvent(tx, ctx, {
          type: "profile.account_linked.v1",
          aggregateId: old.id,
          hubId: old.hubId,
          data: { profileId: old.id, userId: p.userId },
        });
        await tx
          .update(profiles)
          .set({
            archivedAt: now,
            archiveReason: "DUPLIKAT",
            mergedIntoProfileId: old.id,
            status: "DITOLAK",
          })
          .where(eq(profiles.id, p.id));
        await audit(tx, ctx, {
          action: "registration.merged_into_existing",
          entity: "profil_member",
          entityId: p.id,
          hubId: p.hubId,
          after: { mergedIntoProfileId: old.id },
          reason: input.reason,
        });
      } else {
        await rejectProfile(tx, ctx, actor, p, input.reason, "DUPLIKAT", {
          archivedAt: now,
          archiveReason: "DUPLIKAT",
          mergedIntoProfileId: old.id,
        });
      }
      return { status: "GUNAKAN_PROFIL_LAMA" as const, profileId: old.id };
    }
    await syncGaps(tx, p);
    return { status: "BUKAN_DUPLIKAT" as const, profileId: p.id };
  });

const sectionSnapshot = (
  p: ProfileRow,
  section: EditableSection,
): Record<string, unknown> | null => {
  switch (section) {
    case "identity":
      return {
        fullName: p.fullName,
        nickname: p.nickname,
        birthDate: p.birthDate,
        sex: p.sex,
        identityType: p.identityType,
      };
    case "contact":
      return { phone: p.phone, email: p.email };
    case "address":
      return {
        address: p.address,
        city: p.city,
        province: p.province,
        postalCode: p.postalCode,
      };
    case "hub":
      return { hubId: p.hubId };
    case "interest":
      return {
        interestedPackage: p.interestedPackage,
        referralSource: p.referralSource,
        referrerName: p.referrerName,
      };
    default:
      return null;
  }
};

const correctionView = (c: typeof corrections.$inferSelect) => ({
  id: c.id,
  profileId: c.profileId,
  section: c.section as EditableSection,
  currentValue: c.currentValue,
  proposedValue: c.proposedValue,
  reason: c.reason,
  status: c.status,
  decidedBy: c.decidedBy,
  decidedAt: c.decidedAt?.toISOString() ?? null,
  createdAt: c.createdAt.toISOString(),
});

export const requestCorrection = async (
  deps: MemberDeps,
  ctx: ActionContext,
  profile: ProfileRow,
  input: {
    section: EditableSection;
    proposedValue: Record<string, unknown>;
    reason: string;
  },
) => {
  if (profile.status !== "TERVERIFIKASI") {
    throw new AppError("INVALID_STATUS_TRANSITION", {
      detail: "Koreksi hanya untuk data yang sudah terverifikasi",
    });
  }
  const parsed = SECTION_SCHEMAS[input.section].safeParse(input.proposedValue);
  if (!parsed.success) {
    throw new AppError("VALIDATION_FAILED", {
      fieldErrors: parsed.error.issues.map((i) => ({
        path: `proposedValue.${i.path.join(".")}`,
        message: i.message,
      })),
    });
  }
  // never store the identity number in clear text in the request
  const proposed = { ...(parsed.data as Record<string, unknown>) };
  if ("identityNumber" in proposed) {
    proposed.identityNumberEnc = deps.cipher.encrypt(
      normalizeIdentityNumber(String(proposed.identityNumber)),
    );
    delete proposed.identityNumber;
  }
  return withTransaction(deps.db, async (tx) => {
    const [row] = await tx
      .insert(corrections)
      .values({
        profileId: profile.id,
        section: input.section,
        currentValue: sectionSnapshot(profile, input.section),
        proposedValue: proposed,
        reason: input.reason,
        createdBy: ctx.actorUserId,
      })
      .returning();
    await audit(tx, ctx, {
      action: "correction.requested",
      entity: "permintaan_koreksi",
      entityId: row!.id,
      hubId: profile.hubId,
    });
    return correctionView(row!);
  });
};

export const listCorrections = async (
  deps: MemberDeps,
  filter: {
    profileId?: string;
    actor?: Principal;
    status?: "DIAJUKAN" | "DISETUJUI" | "DITOLAK";
  },
) => {
  const scope = filter.actor ? hubScope(filter.actor) : undefined;
  const rows = await deps.db
    .select({ c: corrections })
    .from(corrections)
    .innerJoin(profiles, eq(corrections.profileId, profiles.id))
    .where(
      and(
        filter.profileId
          ? eq(corrections.profileId, filter.profileId)
          : undefined,
        filter.status ? eq(corrections.status, filter.status) : undefined,
        scope
          ? inArray(profiles.hubId, scope.length ? scope : [uuidv7()])
          : undefined,
      ),
    )
    .orderBy(desc(corrections.createdAt));
  return rows.map(({ c }) => correctionView(c));
};

export const decideCorrection = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  correctionId: string,
  input: { decision: "DISETUJUI" | "DITOLAK"; notes?: string },
) =>
  withTransaction(deps.db, async (tx) => {
    const [c] = await tx
      .select()
      .from(corrections)
      .where(eq(corrections.id, correctionId))
      .for("update");
    if (!c) throw new AppError("NOT_FOUND");
    const p = await loadForStaff(tx, actor, c.profileId, { lock: true });
    if (c.status !== "DIAJUKAN")
      throw new AppError("CORRECTION_ALREADY_DECIDED");
    if (c.createdBy === actor.userId)
      throw new AppError("SELF_APPROVAL_FORBIDDEN");
    if (input.decision === "DISETUJUI") {
      const proposed = { ...c.proposedValue };
      if (proposed.identityNumberEnc) {
        proposed.identityNumber = deps.cipher.decrypt(
          String(proposed.identityNumberEnc),
        );
        delete proposed.identityNumberEnc;
      }
      const { before, after } = await applySection(
        deps,
        tx,
        p,
        ctx,
        c.section as EditableSection,
        proposed,
      );
      await audit(tx, ctx, {
        action: `correction.applied.${c.section}`,
        entity: "profil_member",
        entityId: p.id,
        hubId: p.hubId,
        before,
        after,
        reason: c.reason,
      });
      await enqueueEvent(tx, ctx, {
        type: "member.profile_updated.v1",
        aggregateId: p.id,
        hubId: p.hubId,
        data: { memberId: p.id, sections: [c.section] },
      });
    }
    const [row] = await tx
      .update(corrections)
      .set({
        status: input.decision,
        decidedBy: actor.userId,
        decidedAt: new Date(),
        decisionNotes: input.notes ?? null,
      })
      .where(eq(corrections.id, c.id))
      .returning();
    await audit(tx, ctx, {
      action: `correction.${input.decision.toLowerCase()}`,
      entity: "permintaan_koreksi",
      entityId: c.id,
      hubId: p.hubId,
      reason: input.notes ?? null,
    });
    return correctionView(row!);
  });

export const searchProfiles = async (
  deps: MemberDeps,
  q: { q?: string; birthDate?: string; phone?: string; identityNo?: string },
) => {
  const conds = [];
  if (q.identityNo)
    conds.push(
      eq(
        profiles.identityNumberHmac,
        deps.hmac(normalizeIdentityNumber(q.identityNo)),
      ),
    );
  if (q.phone) conds.push(eq(profiles.phone, q.phone));
  if (q.q)
    conds.push(
      sql`similarity(${profiles.normalizedName}, ${normalizeName(q.q)}) >= 0.4`,
    );
  if (q.birthDate) conds.push(eq(profiles.birthDate, q.birthDate));
  if (!conds.length)
    throw new AppError("VALIDATION_FAILED", {
      detail: "Isi minimal satu kriteria pencarian",
    });
  const rows = await deps.db
    .select()
    .from(profiles)
    .where(and(isNull(profiles.archivedAt), or(...conds)))
    .limit(25);
  return rows.map((p) => ({
    profileId: p.id,
    memberNumber: p.memberNumber,
    fullName: p.fullName,
    hubId: p.hubId,
    registrationStatus: p.status,
  }));
};

export const documentDownloadUrl = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  profileId: string,
  documentId: string,
) => {
  const p = await loadForStaff(deps.db, actor, profileId);
  const [doc] = await deps.db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.id, documentId),
        eq(documents.profileId, p.id),
        isNull(documents.deletedAt),
      ),
    );
  if (!doc || !doc.uploadedAt) throw new AppError("DOCUMENT_NOT_FOUND");
  const signed = await deps.storage.createDownloadUrl({
    key: doc.objectKey,
    fileName: doc.fileName,
  });
  await withTransaction(deps.db, (tx) =>
    audit(tx, ctx, {
      action: "document.downloaded",
      entity: "dokumen_member",
      entityId: doc.id,
      hubId: p.hubId,
    }),
  );
  return { url: signed.url, expiresAt: signed.expiresAt.toISOString() };
};
