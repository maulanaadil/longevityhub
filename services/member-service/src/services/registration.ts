import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import {
  SECTION_SCHEMAS,
  type EditableSection,
  type RegistrationSection,
} from "@repo/contracts";
import {
  addBusinessDays,
  AppError,
  assertVersion,
  audit,
  enqueueEvent,
  normalizePhone,
  uuidv7,
  withTransaction,
  type ActionContext,
  type DbOrTx,
} from "@repo/service-kit";
import { objectKey } from "@repo/storage";
import type { z } from "zod";
import {
  communicationPreferences,
  communityOrigins,
  consents,
  consentTexts,
  documents,
  duplicateCandidates,
  emergencyContacts,
  profiles,
  reviews,
} from "../db/schema";
import { normalizeIdentityNumber, normalizeName } from "../domain/normalize";
import { editableSections, unmetRequirements } from "../domain/requirements";
import {
  activeRuleSet,
  buildRegistrationView,
  consentTextsInForce,
  getHub,
  getProfile,
  getProfileByUser,
  loadSnapshot,
  syncGaps,
  type MemberDeps,
  type ProfileRow,
} from "./data";

const assertEditable = (p: ProfileRow, section: RegistrationSection) => {
  if (p.status === "MENUNGGU_REVIEW") throw new AppError("REGISTRATION_LOCKED");
  if (!editableSections(p.status, p.fixNotes).includes(section)) {
    throw new AppError("SECTION_NOT_EDITABLE", {
      extra: { section, status: p.status },
    });
  }
};

const bumpProfile = (
  tx: DbOrTx,
  p: ProfileRow,
  ctx: ActionContext,
  patch: Partial<typeof profiles.$inferInsert> = {},
) =>
  tx
    .update(profiles)
    .set({ ...patch, version: p.version + 1, updatedBy: ctx.actorUserId })
    .where(eq(profiles.id, p.id))
    .returning()
    .then((rows) => rows[0]!);

/** Called by the app right after sign-up (and by the user.registered.v1 safety net). Idempotent. */
export const ensureRegistration = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  prefill: { phone?: string | null; email?: string | null } = {},
) => {
  const result = await withTransaction(deps.db, async (tx) => {
    const [existing] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    if (existing) {
      if (existing.archivedAt && existing.status === "BELUM_LENGKAP") {
        const [revived] = await tx
          .update(profiles)
          .set({ archivedAt: null, archiveReason: null })
          .where(eq(profiles.id, existing.id))
          .returning();
        return { profile: revived!, created: false };
      }
      const missingContact =
        existing.status === "BELUM_LENGKAP" && !existing.phone && prefill.phone;
      if (missingContact) {
        // the user.registered.v1 safety net may have created the draft without contact data
        const [filled] = await tx
          .update(profiles)
          .set({
            phone: normalizePhone(prefill.phone!),
            email: existing.email ?? prefill.email?.toLowerCase() ?? null,
          })
          .where(eq(profiles.id, existing.id))
          .returning();
        await syncGaps(tx, filled!);
        return { profile: filled!, created: false };
      }
      return { profile: existing, created: false };
    }
    const id = uuidv7();
    const inserted = await tx
      .insert(profiles)
      .values({
        id,
        userId,
        status: "BELUM_LENGKAP",
        phone: prefill.phone ? normalizePhone(prefill.phone) : null,
        email: prefill.email?.toLowerCase() ?? null,
        createdBy: userId,
      })
      .onConflictDoNothing()
      .returning();
    if (!inserted[0]) {
      const [p] = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.userId, userId));
      return { profile: p!, created: false };
    }
    const profile = inserted[0];
    await enqueueEvent(tx, ctx, {
      type: "registration.created.v1",
      aggregateId: id,
      data: { profileId: id, userId },
    });
    await audit(tx, ctx, {
      action: "registration.created",
      entity: "profil_member",
      entityId: id,
    });
    await syncGaps(tx, profile);
    return { profile, created: true };
  });
  return {
    view: await buildRegistrationView(deps.db, result.profile),
    created: result.created,
  };
};

/** Fetches phone/email from identity-service to prefill the contact section (best effort). */
export const identityPrefill = async (
  deps: MemberDeps,
  userId: string,
  requestId?: string,
) => {
  if (!deps.identity) return {};
  try {
    const me = await deps.identity.client<{
      phone: string | null;
      email: string | null;
    }>(`${deps.identity.baseUrl}/internal/users/${userId}`, { requestId });
    return { phone: me.phone, email: me.email };
  } catch (err) {
    deps.logger.warn({ err }, "identity prefill failed");
    return {};
  }
};

type SectionInput<S extends EditableSection> = z.infer<
  (typeof SECTION_SCHEMAS)[S]
>;

/** Applies a validated section to the profile (used by the member and by approved corrections). */
export const applySection = async (
  deps: MemberDeps,
  tx: DbOrTx,
  p: ProfileRow,
  ctx: ActionContext,
  section: EditableSection,
  raw: unknown,
): Promise<{ profile: ProfileRow; before: unknown; after: unknown }> => {
  const input = SECTION_SCHEMAS[section].parse(raw) as SectionInput<
    typeof section
  >;
  switch (section) {
    case "hub": {
      const { hubId } = input as SectionInput<"hub">;
      const hub = await getHub(tx, hubId);
      if (!hub || hub.status !== "AKTIF") throw new AppError("HUB_NOT_FOUND");
      const profile = await bumpProfile(tx, p, ctx, { hubId });
      return { profile, before: { hubId: p.hubId }, after: { hubId } };
    }
    case "identity": {
      const v = input as SectionInput<"identity">;
      const idNo = normalizeIdentityNumber(v.identityNumber);
      const changedIdentity =
        deps.hmac(idNo) !== p.identityNumberHmac ||
        v.identityType !== p.identityType;
      const profile = await bumpProfile(tx, p, ctx, {
        fullName: v.fullName,
        nickname: v.nickname ?? null,
        normalizedName: normalizeName(v.fullName),
        birthDate: v.birthDate,
        sex: v.sex,
        identityType: v.identityType,
        identityNumberEnc: deps.cipher.encrypt(idNo),
        identityNumberHmac: deps.hmac(idNo),
        identityLast4: idNo.slice(-4),
        // a changed identity must be checked again by the reviewer
        ...(changedIdentity
          ? { identityCheckedAt: null, identityCheckedBy: null }
          : {}),
      });
      const strip = (x: ProfileRow) => ({
        fullName: x.fullName,
        nickname: x.nickname,
        birthDate: x.birthDate,
        sex: x.sex,
        identityType: x.identityType,
        identityNumber: x.identityLast4 ? `••••${x.identityLast4}` : null,
      });
      return { profile, before: strip(p), after: strip(profile) };
    }
    case "contact": {
      const v = input as SectionInput<"contact">;
      const phone = normalizePhone(v.phone);
      if (!phone) throw new AppError("INVALID_PHONE");
      const email = v.email ? v.email.toLowerCase() : null;
      const profile = await bumpProfile(tx, p, ctx, {
        phone,
        email,
        ...(phone !== p.phone
          ? { phoneVerifiedAt: null, phoneVerifiedBy: null }
          : {}),
      });
      return {
        profile,
        before: { phone: p.phone, email: p.email },
        after: { phone, email },
      };
    }
    case "address": {
      const v = input as SectionInput<"address">;
      const profile = await bumpProfile(tx, p, ctx, {
        address: v.address,
        city: v.city,
        province: v.province,
        postalCode: v.postalCode ?? null,
      });
      return {
        profile,
        before: {
          address: p.address,
          city: p.city,
          province: p.province,
          postalCode: p.postalCode,
        },
        after: v,
      };
    }
    case "interest": {
      const v = input as SectionInput<"interest">;
      const profile = await bumpProfile(tx, p, ctx, {
        interestedPackage: v.interestedPackage ?? null,
        referralSource: v.referralSource,
        referrerName: v.referrerName ?? null,
      });
      return {
        profile,
        before: {
          interestedPackage: p.interestedPackage,
          referralSource: p.referralSource,
          referrerName: p.referrerName,
        },
        after: v,
      };
    }
    case "community-origin": {
      const v = input as SectionInput<"community-origin">;
      const [before] = await tx
        .select()
        .from(communityOrigins)
        .where(eq(communityOrigins.profileId, p.id));
      await tx
        .insert(communityOrigins)
        .values({ profileId: p.id, ...v, createdBy: ctx.actorUserId })
        .onConflictDoUpdate({
          target: communityOrigins.profileId,
          set: {
            communityOrInstitution: v.communityOrInstitution ?? null,
            coordinator: v.coordinator ?? null,
            otherCommunities: v.otherCommunities ?? null,
            updatedBy: ctx.actorUserId,
            version: sql`${communityOrigins.version} + 1`,
          },
        });
      const profile = await bumpProfile(tx, p, ctx);
      return { profile, before: before ?? null, after: v };
    }
    case "preferences": {
      const v = input as SectionInput<"preferences">;
      const [before] = await tx
        .select()
        .from(communicationPreferences)
        .where(eq(communicationPreferences.profileId, p.id));
      await tx
        .insert(communicationPreferences)
        .values({ profileId: p.id, ...v, createdBy: ctx.actorUserId })
        .onConflictDoUpdate({
          target: communicationPreferences.profileId,
          set: {
            preferredChannel: v.preferredChannel,
            preferredContactTime: v.preferredContactTime ?? null,
            language: v.language,
            accessibilityNeeds: v.accessibilityNeeds ?? null,
            updatedBy: ctx.actorUserId,
            version: sql`${communicationPreferences.version} + 1`,
          },
        });
      const profile = await bumpProfile(tx, p, ctx);
      return { profile, before: before ?? null, after: v };
    }
  }
};

export const updateSection = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  section: EditableSection,
  body: unknown,
  expectedVersion?: number,
) => {
  const profile = await withTransaction(deps.db, async (tx) => {
    const p = await getProfileByUser(tx, userId, { lock: true });
    assertEditable(p, section);
    assertVersion(p.version, expectedVersion);
    const { profile, before, after } = await applySection(
      deps,
      tx,
      p,
      ctx,
      section,
      body,
    );
    await audit(tx, ctx, {
      action: `registration.section_updated.${section}`,
      entity: "profil_member",
      entityId: p.id,
      hubId: profile.hubId,
      before,
      after,
    });
    await syncGaps(tx, profile);
    return profile;
  });
  return buildRegistrationView(deps.db, profile);
};

type ContactInput = {
  name: string;
  relationship: string;
  phone: string;
  sharedContactReason?: string;
};

const normalizeContact = (c: ContactInput) => {
  const phone = normalizePhone(c.phone);
  if (!phone)
    throw new AppError("INVALID_PHONE", {
      detail: "Nomor kontak darurat tidak valid",
    });
  return { ...c, phone };
};

/** A contact number shared with other people needs a reason (SRS M2.2). */
const assertSharedContactReason = async (
  tx: DbOrTx,
  profileId: string,
  phone: string,
  reason?: string,
) => {
  if (reason) return;
  const [other] = await tx
    .select({ id: emergencyContacts.id })
    .from(emergencyContacts)
    .where(
      and(
        eq(emergencyContacts.phone, phone),
        ne(emergencyContacts.profileId, profileId),
        isNull(emergencyContacts.deletedAt),
      ),
    )
    .limit(1);
  if (other) {
    throw new AppError("VALIDATION_FAILED", {
      detail:
        "Nomor kontak darurat ini juga dipakai orang lain; isi alasan kontak bersama",
      fieldErrors: [
        {
          path: "sharedContactReason",
          message: "Wajib diisi untuk kontak bersama",
        },
      ],
    });
  }
};

export const addEmergencyContact = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  raw: ContactInput,
) =>
  withTransaction(deps.db, async (tx) => {
    const p = await getProfileByUser(tx, userId, { lock: true });
    assertEditable(p, "emergency-contacts");
    const c = normalizeContact(raw);
    await assertSharedContactReason(tx, p.id, c.phone, c.sharedContactReason);
    const [row] = await tx
      .insert(emergencyContacts)
      .values({ profileId: p.id, ...c, createdBy: ctx.actorUserId })
      .returning();
    const profile = await bumpProfile(tx, p, ctx);
    await audit(tx, ctx, {
      action: "registration.emergency_contact_added",
      entity: "kontak_darurat",
      entityId: row!.id,
      hubId: p.hubId,
      after: { name: c.name, relationship: c.relationship },
    });
    await syncGaps(tx, profile);
    return buildRegistrationView(tx, profile);
  });

export const updateEmergencyContact = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  contactId: string,
  raw: ContactInput,
) =>
  withTransaction(deps.db, async (tx) => {
    const p = await getProfileByUser(tx, userId, { lock: true });
    assertEditable(p, "emergency-contacts");
    const c = normalizeContact(raw);
    await assertSharedContactReason(tx, p.id, c.phone, c.sharedContactReason);
    const [row] = await tx
      .update(emergencyContacts)
      .set({
        ...c,
        sharedContactReason: c.sharedContactReason ?? null,
        verifiedAt: null,
        verifiedBy: null,
        updatedBy: ctx.actorUserId,
      })
      .where(
        and(
          eq(emergencyContacts.id, contactId),
          eq(emergencyContacts.profileId, p.id),
          isNull(emergencyContacts.deletedAt),
        ),
      )
      .returning();
    if (!row)
      throw new AppError("NOT_FOUND", {
        detail: "Kontak darurat tidak ditemukan",
      });
    const profile = await bumpProfile(tx, p, ctx);
    await audit(tx, ctx, {
      action: "registration.emergency_contact_updated",
      entity: "kontak_darurat",
      entityId: contactId,
      hubId: p.hubId,
    });
    await syncGaps(tx, profile);
    return buildRegistrationView(tx, profile);
  });

export const removeEmergencyContact = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  contactId: string,
) =>
  withTransaction(deps.db, async (tx) => {
    const p = await getProfileByUser(tx, userId, { lock: true });
    assertEditable(p, "emergency-contacts");
    const [row] = await tx
      .update(emergencyContacts)
      .set({ deletedAt: new Date(), updatedBy: ctx.actorUserId })
      .where(
        and(
          eq(emergencyContacts.id, contactId),
          eq(emergencyContacts.profileId, p.id),
          isNull(emergencyContacts.deletedAt),
        ),
      )
      .returning();
    if (!row)
      throw new AppError("NOT_FOUND", {
        detail: "Kontak darurat tidak ditemukan",
      });
    const profile = await bumpProfile(tx, p, ctx);
    await audit(tx, ctx, {
      action: "registration.emergency_contact_removed",
      entity: "kontak_darurat",
      entityId: contactId,
      hubId: p.hubId,
    });
    await syncGaps(tx, profile);
    return buildRegistrationView(tx, profile);
  });

export const createDocumentUpload = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  input: {
    type: "IDENTITAS" | "LAINNYA";
    fileName: string;
    contentType: string;
    sizeBytes: number;
  },
) => {
  const p = await getProfileByUser(deps.db, userId);
  assertEditable(p, "documents");
  const id = uuidv7();
  const key = objectKey({
    service: "member",
    hubId: p.hubId,
    ownerId: p.id,
    objectId: id,
  });
  await withTransaction(deps.db, async (tx) => {
    await tx.insert(documents).values({
      id,
      profileId: p.id,
      type: input.type,
      objectKey: key,
      fileName: input.fileName,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      createdBy: ctx.actorUserId,
    });
  });
  const signed = await deps.storage.createUploadUrl({
    key,
    contentType: input.contentType,
  });
  return {
    documentId: id,
    uploadUrl: signed.url,
    method: signed.method === "POST" ? ("POST" as const) : ("PUT" as const),
    headers: signed.headers,
    expiresAt: signed.expiresAt.toISOString(),
  };
};

export const confirmDocumentUpload = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  documentId: string,
) => {
  const p = await getProfileByUser(deps.db, userId);
  assertEditable(p, "documents");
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
  if (!doc) throw new AppError("DOCUMENT_NOT_FOUND");
  const info = await deps.storage.stat(doc.objectKey);
  if (!info)
    throw new AppError("DOCUMENT_NOT_FOUND", {
      detail: "Berkas belum terunggah",
    });
  if (info.sizeBytes > 10 * 1024 * 1024)
    throw new AppError("VALIDATION_FAILED", {
      detail: "Ukuran berkas melebihi 10 MB",
    });
  const profile = await withTransaction(deps.db, async (tx) => {
    const locked = await getProfile(tx, p.id, { lock: true });
    await tx
      .update(documents)
      .set({
        uploadedAt: new Date(),
        uploadedBy: ctx.actorUserId,
        sizeBytes: info.sizeBytes,
      })
      .where(eq(documents.id, doc.id));
    const updated = await bumpProfile(
      tx,
      locked,
      ctx,
      doc.type === "IDENTITAS" ? { identityCheckedAt: null } : {},
    );
    await audit(tx, ctx, {
      action: "registration.document_uploaded",
      entity: "dokumen_member",
      entityId: doc.id,
      hubId: p.hubId,
    });
    await syncGaps(tx, updated);
    return updated;
  });
  return buildRegistrationView(deps.db, profile);
};

export const removeDocument = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  documentId: string,
) =>
  withTransaction(deps.db, async (tx) => {
    const p = await getProfileByUser(tx, userId, { lock: true });
    assertEditable(p, "documents");
    const [doc] = await tx
      .update(documents)
      .set({ deletedAt: new Date(), updatedBy: ctx.actorUserId })
      .where(
        and(
          eq(documents.id, documentId),
          eq(documents.profileId, p.id),
          isNull(documents.deletedAt),
        ),
      )
      .returning();
    if (!doc) throw new AppError("DOCUMENT_NOT_FOUND");
    const profile = await bumpProfile(tx, p, ctx);
    await audit(tx, ctx, {
      action: "registration.document_removed",
      entity: "dokumen_member",
      entityId: doc.id,
      hubId: p.hubId,
    });
    await syncGaps(tx, profile);
    return buildRegistrationView(tx, profile);
  });

export const recordConsents = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  input: {
    decisions: {
      consentTextId: string;
      decision: "SETUJU" | "TIDAK_SETUJU";
      signer: "MEMBER" | "WALI";
      signerName?: string;
    }[];
    deviceInfo?: string;
  },
) =>
  withTransaction(deps.db, async (tx) => {
    const p = await getProfileByUser(tx, userId, { lock: true });
    assertEditable(p, "consents");
    const inForce = await consentTextsInForce(tx);
    const inForceIds = new Set(inForce.map((t) => t.id));
    for (const d of input.decisions) {
      if (!inForceIds.has(d.consentTextId))
        throw new AppError("CONSENT_TEXT_NOT_ACTIVE");
    }
    const texts = await tx
      .select()
      .from(consentTexts)
      .where(
        inArray(
          consentTexts.id,
          input.decisions.map((d) => d.consentTextId),
        ),
      );
    for (const d of input.decisions) {
      const text = texts.find((t) => t.id === d.consentTextId)!;
      const [row] = await tx
        .insert(consents)
        .values({
          profileId: p.id,
          consentTextId: d.consentTextId,
          decision: d.decision,
          signer: d.signer,
          signerName: d.signerName ?? null,
          method: "DIGITAL",
          deviceInfo: input.deviceInfo ?? null,
          createdBy: ctx.actorUserId,
        })
        .returning();
      await enqueueEvent(tx, ctx, {
        type: "consent.recorded.v1",
        aggregateId: p.id,
        hubId: p.hubId,
        data: {
          profileId: p.id,
          consentType: text.type,
          textVersion: text.textVersion,
          decision: d.decision,
        },
      });
      await audit(tx, ctx, {
        action: "consent.recorded",
        entity: "persetujuan",
        entityId: row!.id,
        hubId: p.hubId,
        after: {
          type: text.type,
          version: text.textVersion,
          decision: d.decision,
          signer: d.signer,
        },
      });
    }
    const profile = await bumpProfile(tx, p, ctx);
    await syncGaps(tx, profile);
    return buildRegistrationView(tx, profile);
  });

/** Finds possible duplicates of `p` among other (non-archived) profiles (M2-R01, M2.2). */
export const detectDuplicates = async (tx: DbOrTx, p: ProfileRow) => {
  const found: {
    matchedProfileId: string;
    matchType: "IDENTITAS" | "TELEPON" | "EMAIL" | "NAMA_TANGGAL_LAHIR";
    score: number;
  }[] = [];
  const others = and(ne(profiles.id, p.id), isNull(profiles.archivedAt));
  if (p.identityNumberHmac) {
    const rows = await tx
      .select({ id: profiles.id })
      .from(profiles)
      .where(
        and(others, eq(profiles.identityNumberHmac, p.identityNumberHmac)),
      );
    for (const r of rows)
      found.push({ matchedProfileId: r.id, matchType: "IDENTITAS", score: 1 });
  }
  if (p.phone) {
    const rows = await tx
      .select({ id: profiles.id })
      .from(profiles)
      .where(and(others, eq(profiles.phone, p.phone)));
    for (const r of rows)
      found.push({ matchedProfileId: r.id, matchType: "TELEPON", score: 0.7 });
  }
  if (p.email) {
    const rows = await tx
      .select({ id: profiles.id })
      .from(profiles)
      .where(and(others, eq(profiles.email, p.email)));
    for (const r of rows)
      found.push({ matchedProfileId: r.id, matchType: "EMAIL", score: 0.7 });
  }
  if (p.normalizedName && p.birthDate) {
    // Same name alone is not a duplicate: date of birth must match too.
    const rows = await tx
      .select({
        id: profiles.id,
        score: sql<number>`similarity(${profiles.normalizedName}, ${p.normalizedName})`,
      })
      .from(profiles)
      .where(
        and(
          others,
          eq(profiles.birthDate, p.birthDate),
          sql`similarity(${profiles.normalizedName}, ${p.normalizedName}) >= 0.6`,
        ),
      );
    for (const r of rows)
      found.push({
        matchedProfileId: r.id,
        matchType: "NAMA_TANGGAL_LAHIR",
        score: Number(r.score),
      });
  }
  return found;
};

export const submitRegistration = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
) => {
  const profile = await withTransaction(deps.db, async (tx) => {
    const p = await getProfileByUser(tx, userId, { lock: true });
    if (p.status === "MENUNGGU_REVIEW")
      throw new AppError("REGISTRATION_LOCKED");
    if (p.status !== "BELUM_LENGKAP" && p.status !== "PERLU_PERBAIKAN")
      throw new AppError("INVALID_STATUS_TRANSITION");

    const { rules } = await activeRuleSet(tx);
    const unmet = unmetRequirements(rules, await loadSnapshot(tx, p), "MEMBER");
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
    if (!hub || hub.status !== "AKTIF") throw new AppError("HUB_NOT_FOUND");

    const now = new Date();
    const round = p.reviewRound + 1;
    const reviewDueAt = addBusinessDays(
      now,
      deps.reviewSlaDays,
      hub.timezone,
      deps.calendar,
    );
    const [updated] = await tx
      .update(profiles)
      .set({
        status: "MENUNGGU_REVIEW",
        submittedAt: now,
        reviewDueAt,
        reviewRound: round,
        fixNotes: null,
        fixRequestedAt: null,
        version: p.version + 1,
        updatedBy: ctx.actorUserId,
      })
      .where(eq(profiles.id, p.id))
      .returning();
    await tx
      .insert(reviews)
      .values({
        profileId: p.id,
        round,
        reviewerId: p.reviewerId,
        createdBy: ctx.actorUserId,
      });

    for (const d of await detectDuplicates(tx, updated!)) {
      const [existing] = await tx
        .select()
        .from(duplicateCandidates)
        .where(
          and(
            eq(duplicateCandidates.profileId, p.id),
            eq(duplicateCandidates.matchedProfileId, d.matchedProfileId),
            eq(duplicateCandidates.matchType, d.matchType),
          ),
        );
      if (existing) continue; // decisions already made stay valid
      await tx
        .insert(duplicateCandidates)
        .values({ profileId: p.id, ...d, createdBy: ctx.actorUserId });
      await enqueueEvent(tx, ctx, {
        type: "duplicate.flagged.v1",
        aggregateId: p.id,
        hubId: p.hubId,
        data: {
          profileId: p.id,
          matchedProfileId: d.matchedProfileId,
          matchType: d.matchType,
        },
      });
    }

    await enqueueEvent(tx, ctx, {
      type: "registration.submitted.v1",
      aggregateId: p.id,
      aggregateVersion: updated!.version,
      hubId: p.hubId,
      data: {
        profileId: p.id,
        hubId: p.hubId!,
        round,
        reviewDueAt: reviewDueAt.toISOString(),
      },
    });
    await audit(tx, ctx, {
      action: "registration.submitted",
      entity: "profil_member",
      entityId: p.id,
      hubId: p.hubId,
      before: { status: p.status },
      after: { status: "MENUNGGU_REVIEW", round },
    });
    await syncGaps(tx, updated!);
    return updated!;
  });
  return buildRegistrationView(deps.db, profile);
};

export const withdrawConsent = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  consentId: string,
  reason: string,
) => {
  const profile = await withTransaction(deps.db, async (tx) => {
    const p = await getProfileByUser(tx, userId, { lock: true });
    const [row] = await tx
      .select({ consent: consents, text: consentTexts })
      .from(consents)
      .innerJoin(consentTexts, eq(consents.consentTextId, consentTexts.id))
      .where(and(eq(consents.id, consentId), eq(consents.profileId, p.id)));
    if (!row || row.consent.withdrawnAt || row.consent.decision !== "SETUJU")
      throw new AppError("CONSENT_NOT_WITHDRAWABLE");
    if (p.status === "MENUNGGU_REVIEW")
      throw new AppError("REGISTRATION_LOCKED");
    await tx
      .update(consents)
      .set({
        withdrawnAt: new Date(),
        withdrawReason: reason,
        updatedBy: ctx.actorUserId,
      })
      .where(eq(consents.id, consentId));
    await enqueueEvent(tx, ctx, {
      type: "consent.withdrawn.v1",
      aggregateId: p.id,
      hubId: p.hubId,
      data: {
        profileId: p.id,
        consentType: row.text.type,
        textVersion: row.text.textVersion,
      },
    });
    await audit(tx, ctx, {
      action: "consent.withdrawn",
      entity: "persetujuan",
      entityId: consentId,
      hubId: p.hubId,
      reason,
    });
    let updated = await bumpProfile(tx, p, ctx);
    if (row.text.mandatory && p.status === "TERVERIFIKASI") {
      // Registration needs to be re-checked; the Member ID is kept.
      [updated] = (await tx
        .update(profiles)
        .set({
          status: "PERLU_PERBAIKAN",
          fixNotes: {
            consents:
              "Persetujuan wajib dicabut; setujui kembali agar data dapat diverifikasi ulang",
          },
          fixRequestedAt: new Date(),
        })
        .where(eq(profiles.id, p.id))
        .returning()) as [ProfileRow];
      await enqueueEvent(tx, ctx, {
        type: "member.reverification_required.v1",
        aggregateId: p.id,
        hubId: p.hubId,
        data: { memberId: p.id, reasonCode: "PERSETUJUAN_WAJIB_DICABUT" },
      });
      await audit(tx, ctx, {
        action: "registration.reverification_required",
        entity: "profil_member",
        entityId: p.id,
        hubId: p.hubId,
        before: { status: p.status },
        after: { status: "PERLU_PERBAIKAN" },
        reason,
      });
    }
    await syncGaps(tx, updated);
    return updated;
  });
  return buildRegistrationView(deps.db, profile);
};
