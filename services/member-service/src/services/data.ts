import { and, desc, eq, gt, isNotNull, isNull, lte, or } from "drizzle-orm";
import type {
  RegistrationSection,
  RegistrationView,
  RequirementCode,
} from "@repo/contracts";
import {
  AppError,
  type BusinessCalendar,
  type DbOrTx,
  type FieldCipher,
  type InternalClient,
  type Logger,
} from "@repo/service-kit";
import type { StorageDriver } from "@repo/storage";
import {
  communicationPreferences,
  communityOrigins,
  consents,
  consentTexts,
  documents,
  duplicateCandidates,
  emergencyContacts,
  gaps,
  hubRefs,
  profiles,
  ruleSets,
} from "../db/schema";
import { maskIdentity } from "../domain/normalize";
import {
  editableSections,
  unmetRequirements,
  type RegistrationSnapshot,
  type RequirementRule,
} from "../domain/requirements";

export const SERVICE = "member-service";

export interface MemberDeps {
  db: import("@repo/service-kit").Db;
  cipher: FieldCipher;
  hmac: (value: string) => string;
  storage: StorageDriver;
  calendar: BusinessCalendar;
  reviewSlaDays: number;
  identity: { client: InternalClient; baseUrl: string } | null;
  logger: Logger;
}

export type ProfileRow = typeof profiles.$inferSelect;

export const getProfile = async (
  db: DbOrTx,
  id: string,
  opts: { lock?: boolean } = {},
) => {
  const q = db.select().from(profiles).where(eq(profiles.id, id));
  const [p] = opts.lock ? await q.for("update") : await q;
  if (!p) throw new AppError("REGISTRATION_NOT_FOUND");
  return p;
};

export const getProfileByUser = async (
  db: DbOrTx,
  userId: string,
  opts: { lock?: boolean } = {},
) => {
  const q = db.select().from(profiles).where(eq(profiles.userId, userId));
  const [p] = opts.lock ? await q.for("update") : await q;
  if (!p)
    throw new AppError("REGISTRATION_NOT_FOUND", {
      detail: "Pendaftaran belum dibuat",
    });
  return p;
};

export const getHub = async (db: DbOrTx, hubId: string | null) => {
  if (!hubId) return undefined;
  const [h] = await db.select().from(hubRefs).where(eq(hubRefs.hubId, hubId));
  return h;
};

export const activeRuleSet = async (db: DbOrTx, at = new Date()) => {
  const [rs] = await db
    .select()
    .from(ruleSets)
    .where(lte(ruleSets.effectiveFrom, at))
    .orderBy(desc(ruleSets.ruleVersion))
    .limit(1);
  if (!rs)
    throw new AppError("INTERNAL_ERROR", {
      detail: "Aturan registrasi belum dikonfigurasi",
    });
  return {
    version: rs.ruleVersion,
    rules: rs.requirements as RequirementRule[],
  };
};

/** Latest version of each consent type that is in force at `at`. */
export const consentTextsInForce = async (db: DbOrTx, at = new Date()) => {
  const rows = await db
    .select()
    .from(consentTexts)
    .where(
      and(
        lte(consentTexts.effectiveFrom, at),
        or(isNull(consentTexts.effectiveTo), gt(consentTexts.effectiveTo, at)),
      ),
    )
    .orderBy(desc(consentTexts.textVersion));
  const byType = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!byType.has(r.type)) byType.set(r.type, r);
  return [...byType.values()];
};

/** Latest decision per consent text (append-only history). */
export const currentConsents = async (db: DbOrTx, profileId: string) => {
  const rows = await db
    .select({ consent: consents, text: consentTexts })
    .from(consents)
    .innerJoin(consentTexts, eq(consents.consentTextId, consentTexts.id))
    .where(eq(consents.profileId, profileId))
    .orderBy(desc(consents.decidedAt), desc(consents.id));
  const latest = new Map<string, (typeof rows)[number]>();
  for (const r of rows)
    if (!latest.has(r.consent.consentTextId))
      latest.set(r.consent.consentTextId, r);
  return [...latest.values()];
};

export const loadSnapshot = async (
  db: DbOrTx,
  p: ProfileRow,
): Promise<RegistrationSnapshot> => {
  // Sequential on purpose: queries on one transaction client must not overlap.
  const contacts = await db
    .select({ id: emergencyContacts.id })
    .from(emergencyContacts)
    .where(
      and(
        eq(emergencyContacts.profileId, p.id),
        isNull(emergencyContacts.deletedAt),
      ),
    );
  const docs = await db
    .select({ id: documents.id })
    .from(documents)
    .where(
      and(
        eq(documents.profileId, p.id),
        eq(documents.type, "IDENTITAS"),
        isNull(documents.deletedAt),
        isNotNull(documents.uploadedAt),
      ),
    );
  const texts = await consentTextsInForce(db);
  const current = await currentConsents(db, p.id);
  const dups = await db
    .select({ id: duplicateCandidates.id })
    .from(duplicateCandidates)
    .where(
      and(
        eq(duplicateCandidates.profileId, p.id),
        eq(duplicateCandidates.status, "PERLU_REVIEW"),
      ),
    );
  return {
    hubId: p.hubId,
    fullName: p.fullName,
    birthDate: p.birthDate,
    sex: p.sex,
    phone: p.phone,
    address: p.address,
    city: p.city,
    province: p.province,
    identityType: p.identityType,
    hasIdentityNumber: !!p.identityNumberEnc,
    identityDocumentUploaded: docs.length > 0,
    emergencyContactCount: contacts.length,
    mandatoryConsentTextIds: texts.filter((t) => t.mandatory).map((t) => t.id),
    rightsTextId: texts.find((t) => t.type === "HAK_KEWAJIBAN")?.id ?? null,
    agreedConsentTextIds: current
      .filter((c) => c.consent.decision === "SETUJU" && !c.consent.withdrawnAt)
      .map((c) => c.consent.consentTextId),
    phoneVerified: !!p.phoneVerifiedAt,
    identityChecked: !!p.identityCheckedAt,
    teachBackDone: !!p.teachBackAt,
    openDuplicates: dups.length,
  };
};

/**
 * Keeps `kekurangan_registrasi` in line with the rules (M2-R02).
 * Member-side gaps: PIC = member. Admin-side gaps exist only while a submission is under review:
 * PIC = reviewer, due = review deadline.
 */
export const syncGaps = async (db: DbOrTx, p: ProfileRow) => {
  const { version, rules } = await activeRuleSet(db);
  const snapshot = await loadSnapshot(db, p);
  const underReview = p.status === "MENUNGGU_REVIEW";
  const finished = p.status === "TERVERIFIKASI" || p.status === "DITOLAK";
  const unmet = finished
    ? []
    : unmetRequirements(rules, snapshot).filter(
        (r) => r.side === "MEMBER" || underReview,
      );
  const unmetCodes = new Set(unmet.map((r) => r.code));

  const open = await db
    .select()
    .from(gaps)
    .where(and(eq(gaps.profileId, p.id), eq(gaps.status, "TERBUKA")));
  const now = new Date();

  for (const g of open) {
    if (!unmetCodes.has(g.code as RequirementCode)) {
      await db
        .update(gaps)
        .set({
          status: p.status === "DITOLAK" ? "DIBATALKAN" : "SELESAI",
          resolvedAt: now,
        })
        .where(eq(gaps.id, g.id));
    } else if (
      g.side === "ADMIN" &&
      (g.picUserId !== p.reviewerId ||
        g.dueAt?.getTime() !== p.reviewDueAt?.getTime())
    ) {
      await db
        .update(gaps)
        .set({ picUserId: p.reviewerId, dueAt: p.reviewDueAt })
        .where(eq(gaps.id, g.id));
    }
  }
  const openCodes = new Set(open.map((g) => g.code));
  const toOpen = unmet.filter((r) => !openCodes.has(r.code));
  if (toOpen.length) {
    await db.insert(gaps).values(
      toOpen.map((r) => ({
        profileId: p.id,
        ruleVersion: version,
        code: r.code,
        side: r.side,
        description: r.description,
        picUserId: r.side === "MEMBER" ? p.userId : p.reviewerId,
        dueAt: r.side === "ADMIN" ? p.reviewDueAt : null,
      })),
    );
  }
  return { unmet, snapshot };
};

export const buildRegistrationView = async (
  db: DbOrTx,
  p: ProfileRow,
): Promise<RegistrationView> => {
  const [origin] = await db
    .select()
    .from(communityOrigins)
    .where(eq(communityOrigins.profileId, p.id));
  const [prefs] = await db
    .select()
    .from(communicationPreferences)
    .where(eq(communicationPreferences.profileId, p.id));
  const contacts = await db
    .select()
    .from(emergencyContacts)
    .where(
      and(
        eq(emergencyContacts.profileId, p.id),
        isNull(emergencyContacts.deletedAt),
      ),
    );
  const docs = await db
    .select()
    .from(documents)
    .where(and(eq(documents.profileId, p.id), isNull(documents.deletedAt)));
  const current = await currentConsents(db, p.id);
  const openGaps = await db
    .select()
    .from(gaps)
    .where(and(eq(gaps.profileId, p.id), eq(gaps.status, "TERBUKA")));

  return {
    profileId: p.id,
    userId: p.userId,
    status: p.status,
    memberNumber: p.memberNumber,
    hubId: p.hubId,
    sections: {
      identity: {
        fullName: p.fullName ?? undefined,
        nickname: p.nickname ?? undefined,
        birthDate: p.birthDate ?? undefined,
        sex: p.sex ?? undefined,
        identityType: p.identityType ?? undefined,
        identityNumberMasked: maskIdentity(p.identityLast4),
      },
      contact: {
        phone: p.phone,
        phoneVerifiedAt: p.phoneVerifiedAt?.toISOString() ?? null,
        email: p.email,
      },
      address: {
        address: p.address ?? undefined,
        city: p.city ?? undefined,
        province: p.province ?? undefined,
        postalCode: p.postalCode ?? undefined,
      },
      communityOrigin: {
        communityOrInstitution: origin?.communityOrInstitution ?? undefined,
        coordinator: origin?.coordinator ?? undefined,
        otherCommunities: origin?.otherCommunities ?? undefined,
      },
      preferences: {
        preferredChannel:
          (prefs?.preferredChannel as
            "TELEPON" | "WHATSAPP" | "EMAIL" | undefined) ?? undefined,
        preferredContactTime: prefs?.preferredContactTime ?? undefined,
        language: prefs?.language ?? undefined,
        accessibilityNeeds: prefs?.accessibilityNeeds ?? undefined,
      },
      interest: {
        interestedPackage: p.interestedPackage ?? undefined,
        referralSource:
          (p.referralSource as RegistrationView["sections"]["interest"]["referralSource"]) ??
          undefined,
        referrerName: p.referrerName ?? undefined,
      },
    },
    emergencyContacts: contacts.map((c) => ({
      id: c.id,
      name: c.name,
      relationship: c.relationship,
      phone: c.phone,
      sharedContactReason: c.sharedContactReason ?? undefined,
      verifiedAt: c.verifiedAt?.toISOString() ?? null,
    })),
    documents: docs.map((d) => ({
      id: d.id,
      type: d.type,
      fileName: d.fileName,
      contentType: d.contentType,
      sizeBytes: d.sizeBytes,
      uploadedAt: d.uploadedAt?.toISOString() ?? null,
    })),
    consents: current.map(({ consent: c, text }) => ({
      id: c.id,
      consentTextId: c.consentTextId,
      type: text.type,
      version: text.textVersion,
      decision: c.decision,
      signer: c.signer,
      decidedAt: c.decidedAt.toISOString(),
      withdrawnAt: c.withdrawnAt?.toISOString() ?? null,
      teachBackConfirmed: c.teachBackConfirmed,
    })),
    gaps: openGaps.map((g) => ({
      code: g.code as RequirementCode,
      side: g.side,
      description: g.description,
      picUserId: g.picUserId,
      dueAt: g.dueAt?.toISOString() ?? null,
    })),
    fixRequest:
      p.status === "PERLU_PERBAIKAN" && p.fixNotes
        ? {
            round: p.reviewRound,
            notes: p.fixNotes,
            requestedAt: (p.fixRequestedAt ?? p.updatedAt).toISOString(),
          }
        : null,
    editableSections: editableSections(
      p.status,
      p.fixNotes,
    ) as RegistrationSection[],
    submittedAt: p.submittedAt?.toISOString() ?? null,
    reviewDueAt: p.reviewDueAt?.toISOString() ?? null,
    verifiedAt: p.verifiedAt?.toISOString() ?? null,
    version: p.version,
  };
};
