import { and, desc, eq, isNull, lt, max, sql } from "drizzle-orm";
import type { ConsentType, EventPayload } from "@repo/contracts";
import {
  AppError,
  audit,
  systemContext,
  withTransaction,
  type ActionContext,
  type DbOrTx,
} from "@repo/service-kit";
import { consentTexts, hubRefs, profiles } from "../db/schema";
import { consentTextsInForce, SERVICE, type MemberDeps } from "./data";
import { ensureRegistration, identityPrefill } from "./registration";

const textView = (t: typeof consentTexts.$inferSelect) => ({
  id: t.id,
  type: t.type,
  version: t.textVersion,
  title: t.title,
  body: t.body,
  mandatory: t.mandatory,
  effectiveFrom: t.effectiveFrom.toISOString(),
  effectiveTo: t.effectiveTo?.toISOString() ?? null,
  draft: t.draft,
});

export const listConsentTexts = async (
  deps: MemberDeps,
  opts: { all: boolean },
) => {
  if (!opts.all) return (await consentTextsInForce(deps.db)).map(textView);
  const rows = await deps.db
    .select()
    .from(consentTexts)
    .orderBy(consentTexts.type, desc(consentTexts.textVersion));
  return rows.map(textView);
};

/**
 * Publishes a new version of a consent text. Applies forward only (X-R05): earlier decisions keep
 * pointing at the version they were made on; the previous version stops being in force at `effectiveFrom`.
 */
export const publishConsentText = async (
  deps: MemberDeps,
  ctx: ActionContext,
  input: {
    type: ConsentType;
    title: string;
    body: string;
    mandatory: boolean;
    effectiveFrom: string;
  },
) =>
  withTransaction(deps.db, async (tx) => {
    const effectiveFrom = new Date(input.effectiveFrom);
    if (effectiveFrom.getTime() < Date.now() - 60_000) {
      throw new AppError("VALIDATION_FAILED", {
        detail:
          "Tanggal berlaku tidak boleh di masa lalu (tidak berlaku surut)",
      });
    }
    const [{ v } = { v: 0 }] = await tx
      .select({ v: max(consentTexts.textVersion) })
      .from(consentTexts)
      .where(eq(consentTexts.type, input.type));
    await tx
      .update(consentTexts)
      .set({ effectiveTo: effectiveFrom })
      .where(
        and(
          eq(consentTexts.type, input.type),
          isNull(consentTexts.effectiveTo),
        ),
      );
    const [row] = await tx
      .insert(consentTexts)
      .values({
        type: input.type,
        textVersion: (v ?? 0) + 1,
        title: input.title,
        body: input.body,
        mandatory: input.mandatory,
        effectiveFrom,
        draft: false,
        approvedBy: ctx.actorUserId,
        createdBy: ctx.actorUserId,
      })
      .returning();
    await audit(tx, ctx, {
      action: "consent_text.published",
      entity: "teks_persetujuan",
      entityId: row!.id,
      after: textView(row!),
    });
    return textView(row!);
  });

export const upsertHubRef = async (
  tx: DbOrTx,
  hub: EventPayload<"hub.created.v1">,
) =>
  tx
    .insert(hubRefs)
    .values({
      hubId: hub.hubId,
      code: hub.code,
      name: hub.name,
      timezone: hub.timezone,
      status: hub.status,
    })
    .onConflictDoUpdate({
      target: hubRefs.hubId,
      set: {
        code: hub.code,
        name: hub.name,
        timezone: hub.timezone,
        status: hub.status,
        updatedAt: new Date(),
      },
    });

/** Startup backfill of the hub projection from identity-service (P1-R02). */
export const backfillHubs = async (deps: MemberDeps) => {
  if (!deps.identity) return 0;
  const { items } = await deps.identity.client<{
    items: {
      id: string;
      code: string;
      name: string;
      timezone: "Asia/Jakarta" | "Asia/Makassar" | "Asia/Jayapura";
      status: "AKTIF" | "NONAKTIF";
    }[];
  }>(`${deps.identity.baseUrl}/internal/hubs`);
  for (const h of items) {
    await upsertHubRef(deps.db, {
      hubId: h.id,
      code: h.code,
      name: h.name,
      timezone: h.timezone,
      status: h.status,
    });
  }
  return items.length;
};

/** Archives `BELUM_LENGKAP` drafts with no activity for N days (P1-V09). Revived on the next POST /me/registration. */
export const archiveInactiveDrafts = async (deps: MemberDeps, days: number) => {
  const ctx = systemContext(SERVICE);
  return withTransaction(deps.db, async (tx) => {
    const rows = await tx
      .update(profiles)
      .set({ archivedAt: new Date(), archiveReason: "DRAF_TIDAK_AKTIF" })
      .where(
        and(
          eq(profiles.status, "BELUM_LENGKAP"),
          isNull(profiles.archivedAt),
          lt(profiles.updatedAt, sql`now() - make_interval(days => ${days})`),
        ),
      )
      .returning({ id: profiles.id });
    for (const r of rows) {
      await audit(tx, ctx, {
        action: "registration.draft_archived",
        entity: "profil_member",
        entityId: r.id,
      });
    }
    return rows.length;
  });
};

/** Safety net for user.registered.v1: create the draft if the app never called POST /me/registration. */
export const onUserRegistered = async (deps: MemberDeps, userId: string) => {
  await ensureRegistration(
    deps,
    systemContext(SERVICE),
    userId,
    await identityPrefill(deps, userId),
  );
};
