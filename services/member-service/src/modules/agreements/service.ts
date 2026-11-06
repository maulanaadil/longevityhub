import { eq } from "drizzle-orm";
import {
  AGREEMENT_DOCUMENTS,
  eligibilityOf,
  type SubmitAgreementsRequest,
} from "@repo/contracts";
import {
  AppError,
  withTransaction,
  type ActionContext,
} from "@repo/service-kit";
import { agreements } from "./schema";
import { profiles } from "../registration/schema";
import { screenings } from "../screening/schema";
import {
  latestAgreements,
  profileView,
  recordAudit,
  type MemberDeps,
} from "../../shared/data";
import {
  hubDoctorIds,
  notifyProgramOrdered,
  openProgramOrder,
} from "../program/service";

/**
 * Hak & kewajiban and consents (SOP Registrasi langkah 7–8), only once the doctor has ruled the
 * member eligible. Required documents need every statement ticked on the current version; once they
 * are all accepted the Order program opens for the hub's doctors.
 */
export const submitAgreements = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  input: SubmitAgreementsRequest,
) => {
  const [profile] = await deps.db
    .select({ hubId: profiles.hubId })
    .from(profiles)
    .where(eq(profiles.userId, userId));
  const doctorIds = profile ? await hubDoctorIds(deps, profile.hubId) : null;
  return withTransaction(deps.db, async (tx) => {
    const [row] = await tx
      .select({ p: profiles, s: screenings })
      .from(profiles)
      .leftJoin(screenings, eq(screenings.profileId, profiles.id))
      .where(eq(profiles.userId, userId))
      .for("update", { of: profiles });
    if (!row) throw new AppError("REGISTRATION_NOT_FOUND");
    const { p, s } = row;
    const eligibility =
      s?.healthStatus && s.directive
        ? eligibilityOf(s.healthStatus, s.directive)
        : null;
    if (
      p.status !== "TERVERIFIKASI" ||
      (eligibility !== "LAYAK" && eligibility !== "LAYAK_BERSYARAT")
    )
      throw new AppError("NOT_ELIGIBLE");

    for (const d of input.decisions) {
      const doc = AGREEMENT_DOCUMENTS[d.type];
      if (d.version !== doc.version)
        throw new AppError("AGREEMENT_OUTDATED", { extra: { type: d.type } });
      const allItems = doc.items.map((i) => i.code);
      const unknown = d.items.filter((code) => !allItems.includes(code));
      if (unknown.length)
        throw new AppError("VALIDATION_FAILED", {
          detail: `Butir tidak dikenal: ${unknown.join(", ")}`,
        });
      const everyItemTicked = allItems.every((code) => d.items.includes(code));
      if (doc.required && (!d.accepted || !everyItemTicked))
        throw new AppError("AGREEMENT_INCOMPLETE", { extra: { type: d.type } });
      if (d.accepted && !everyItemTicked)
        throw new AppError("AGREEMENT_INCOMPLETE", { extra: { type: d.type } });
    }

    await tx.insert(agreements).values(
      input.decisions.map((d) => ({
        profileId: p.id,
        type: d.type,
        version: d.version,
        accepted: d.accepted,
        items: d.accepted ? d.items : [],
        notes: input.notes || null,
      })),
    );
    await recordAudit(tx, ctx, {
      action: "agreements.submitted",
      entity: "persetujuan_member",
      entityId: p.id,
      hubId: p.hubId,
      after: input.decisions.map((d) => ({
        type: d.type,
        version: d.version,
        accepted: d.accepted,
      })),
    });
    const ordered = await openProgramOrder(
      tx,
      p,
      await latestAgreements(tx, p.id),
    );
    if (ordered) {
      await recordAudit(tx, ctx, {
        action: "program.ordered",
        entity: "program_member",
        entityId: ordered.id,
        hubId: p.hubId,
        after: { status: ordered.status },
      });
      await notifyProgramOrdered(tx, ctx, ordered, doctorIds);
    }
    return profileView(tx, p);
  });
};
