import { addMonths, addYears, format, subDays } from "date-fns";
import { and, desc, eq, gte } from "drizzle-orm";
import { ONBOARDING_GUIDE } from "@repo/contracts";
import type {
  BillingPeriod,
  CoachView,
  PassportDataRequest,
  PassportPrintView,
} from "@repo/contracts";
import {
  AppError,
  localDate,
  normalizePhone,
  withTransaction,
  type ActionContext,
  type DbOrTx,
  type Principal,
} from "@repo/service-kit";
import {
  hubRefs,
  memberships,
  passports,
  profiles,
  screenings,
} from "../db/schema";
import { nextPassportNumber } from "../domain/member-number";
import {
  assertSameHub,
  getHub,
  getProfile,
  profileView,
  recordAudit,
  withoutClinicalNotes,
  type InvoiceRow,
  type MemberDeps,
} from "./data";

/** Last day of the period: a monthly membership from 13 Oct ends on 12 Nov. */
export const membershipEndDate = (startDate: string, period: BillingPeriod) => {
  const [y, m, d] = startDate.split("-").map(Number);
  const start = new Date(y!, m! - 1, d!, 12);
  const next = period === "BULANAN" ? addMonths(start, 1) : addYears(start, 1);
  return format(subDays(next, 1), "yyyy-MM-dd");
};

export const savePassportData = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  input: PassportDataRequest,
) =>
  withTransaction(deps.db, async (tx) => {
    const [p] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    if (!p) throw new AppError("REGISTRATION_NOT_FOUND");
    if (p.status !== "TERVERIFIKASI")
      throw new AppError("INVALID_STATUS_TRANSITION", {
        extra: { status: p.status },
      });
    const phone = normalizePhone(input.emergencyContactPhone);
    if (!phone)
      throw new AppError("VALIDATION_FAILED", {
        fieldErrors: [
          {
            path: "emergencyContactPhone",
            message: "Nomor HP kontak darurat tidak valid",
          },
        ],
      });
    const [updated] = await tx
      .update(profiles)
      .set({
        address: input.address,
        communicationPreference: input.communicationPreference,
        emergencyContactName: input.emergencyContactName,
        emergencyContactRelationship: input.emergencyContactRelationship,
        emergencyContactPhone: phone,
      })
      .where(eq(profiles.id, p.id))
      .returning();
    await recordAudit(tx, ctx, {
      action: "profile.passport_data_saved",
      entity: "profil_member",
      entityId: p.id,
      hubId: p.hubId,
    });
    return profileView(tx, updated!);
  });

/**
 * SOP Registrasi langkah 10, done automatically when Admin Hub marks the invoice LUNAS:
 * the membership period starts today (hub time) and the Paspor Sehat is issued. Called inside that transaction.
 */
export const activateMembership = async (
  tx: DbOrTx,
  ctx: ActionContext,
  inv: InvoiceRow,
) => {
  const hub = await getHub(tx, inv.hubId);
  if (!hub) throw new AppError("HUB_NOT_FOUND");
  const startDate = localDate(new Date(), hub.timezone);
  const [membership] = await tx
    .insert(memberships)
    .values({
      profileId: inv.profileId,
      hubId: inv.hubId,
      invoiceId: inv.id,
      packageId: inv.packageId,
      packageName: inv.packageName,
      period: inv.period,
      startDate,
      endDate: membershipEndDate(startDate, inv.period),
    })
    .returning();
  const [passport] = await tx
    .insert(passports)
    .values({
      passportNumber: await nextPassportNumber(tx, hub.code, hub.timezone),
      profileId: inv.profileId,
      membershipId: membership!.id,
    })
    .returning();
  await recordAudit(tx, ctx, {
    action: "membership.activated",
    entity: "periode_membership",
    entityId: membership!.id,
    hubId: inv.hubId,
    after: {
      invoiceId: inv.id,
      startDate,
      endDate: membership!.endDate,
      passportNumber: passport!.passportNumber,
    },
  });
};

type IdentityStaff = { userId: string; name: string; email: string | null };

const staffOfHub = async (
  deps: MemberDeps,
  role: "HEALTH_COACH" | "DOKTER",
  hubId: string,
) => {
  if (!deps.identity) return [];
  const { items } = await deps.identity.client<{ items: IdentityStaff[] }>(
    `${deps.identity.baseUrl}/internal/staff?role=${role}&hubId=${hubId}`,
  );
  return items;
};

export const coachesOfHub = (deps: MemberDeps, hubId: string) =>
  staffOfHub(deps, "HEALTH_COACH", hubId);

export const doctorsOfHub = (deps: MemberDeps, hubId: string) =>
  staffOfHub(deps, "DOKTER", hubId);

export const listDoctors = async (
  deps: MemberDeps,
  actor: Principal,
  hubId: string,
): Promise<{ items: CoachView[] }> => {
  assertSameHub(actor, hubId, "REGISTRATION_NOT_FOUND");
  const items = await doctorsOfHub(deps, hubId);
  return {
    items: items.map((d) => ({
      userId: d.userId,
      name: d.name,
      email: d.email,
    })),
  };
};

export const listCoaches = async (
  deps: MemberDeps,
  actor: Principal,
  hubId: string,
): Promise<{ items: CoachView[] }> => {
  assertSameHub(actor, hubId, "REGISTRATION_NOT_FOUND");
  const items = await coachesOfHub(deps, hubId);
  return {
    items: items.map((c) => ({
      userId: c.userId,
      name: c.name,
      email: c.email,
    })),
  };
};

export const assignCoach = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  membershipId: string,
  coachUserId: string,
) => {
  const [current] = await deps.db
    .select()
    .from(memberships)
    .where(eq(memberships.id, membershipId));
  if (!current) throw new AppError("MEMBERSHIP_NOT_FOUND");
  assertSameHub(actor, current.hubId, "MEMBERSHIP_NOT_FOUND");
  const coach = (await coachesOfHub(deps, current.hubId)).find(
    (c) => c.userId === coachUserId,
  );
  if (!coach) throw new AppError("COACH_NOT_FOUND");

  return withTransaction(deps.db, async (tx) => {
    await tx
      .update(memberships)
      .set({ coachUserId: coach.userId, coachName: coach.name })
      .where(eq(memberships.id, membershipId));
    await recordAudit(tx, ctx, {
      action: "membership.coach_assigned",
      entity: "periode_membership",
      entityId: membershipId,
      hubId: current.hubId,
      before: { coachUserId: current.coachUserId },
      after: { coachUserId: coach.userId },
    });
    return withoutClinicalNotes(
      await profileView(tx, await getProfile(tx, current.profileId), {
        fullNik: true,
      }),
    );
  });
};

export const passportForPrint = async (
  deps: MemberDeps,
  actor: Principal,
  passportId: string,
): Promise<PassportPrintView> => {
  const [row] = await deps.db
    .select({
      passport: passports,
      m: memberships,
      p: profiles,
      s: screenings,
      hubName: hubRefs.name,
    })
    .from(passports)
    .innerJoin(memberships, eq(memberships.id, passports.membershipId))
    .innerJoin(profiles, eq(profiles.id, passports.profileId))
    .leftJoin(screenings, eq(screenings.profileId, profiles.id))
    .leftJoin(hubRefs, eq(hubRefs.hubId, profiles.hubId))
    .where(eq(passports.id, passportId));
  if (!row) throw new AppError("PASSPORT_NOT_FOUND");
  assertSameHub(actor, row.p.hubId, "PASSPORT_NOT_FOUND");
  const { passport, m, p, s } = row;
  return {
    passportId: passport.id,
    passportNumber: passport.passportNumber,
    issuedAt: passport.issuedAt.toISOString(),
    memberNumber: p.memberNumber ?? "",
    fullName: p.fullName,
    birthDate: p.birthDate,
    sex: p.sex,
    phone: p.phone,
    address: p.address,
    communicationPreference: p.communicationPreference,
    emergencyContact:
      p.emergencyContactName &&
      p.emergencyContactRelationship &&
      p.emergencyContactPhone
        ? {
            name: p.emergencyContactName,
            relationship: p.emergencyContactRelationship,
            phone: p.emergencyContactPhone,
          }
        : null,
    hubName: row.hubName,
    packageName: m.packageName,
    startDate: m.startDate,
    endDate: m.endDate,
    coachName: m.coachName,
    healthStatus: s?.healthStatus ?? null,
    directive: s?.directive ?? null,
    screenedAt: s?.decidedAt?.toISOString() ?? null,
  };
};

/** SOP Registrasi langkah 12: the member confirms the onboarding guide; the version is kept as the checklist record. */
export const completeOnboarding = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  version: string,
) =>
  withTransaction(deps.db, async (tx) => {
    if (version !== ONBOARDING_GUIDE.version)
      throw new AppError("VALIDATION_FAILED", {
        detail: "Panduan onboarding sudah diperbarui, muat ulang aplikasi.",
      });
    const [p] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId));
    if (!p) throw new AppError("REGISTRATION_NOT_FOUND");
    const hub = await getHub(tx, p.hubId);
    const [m] = await tx
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.profileId, p.id),
          gte(
            memberships.endDate,
            localDate(new Date(), hub?.timezone ?? "Asia/Jakarta"),
          ),
        ),
      )
      .orderBy(desc(memberships.startDate))
      .limit(1)
      .for("update");
    if (!m) throw new AppError("MEMBERSHIP_NOT_ACTIVE");
    if (!m.onboardingCompletedAt) {
      await tx
        .update(memberships)
        .set({ onboardingCompletedAt: new Date(), onboardingVersion: version })
        .where(eq(memberships.id, m.id));
      await recordAudit(tx, ctx, {
        action: "membership.onboarding_completed",
        entity: "periode_membership",
        entityId: m.id,
        hubId: m.hubId,
        after: { version },
      });
    }
    return profileView(tx, p);
  });
