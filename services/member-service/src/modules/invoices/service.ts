import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import {
  agreementsComplete,
  eligibilityOf,
  finalPrice,
  type CreateInvoiceRequest,
  type InvoiceStatus,
  type ProofUploadRequest,
  type StaffInvoiceView,
} from "@repo/contracts";
import {
  addBusinessDays,
  AppError,
  hubScope,
  uuidv7,
  withTransaction,
  type ActionContext,
  type DbOrTx,
  type Principal,
} from "@repo/service-kit";
import { objectKey } from "@repo/storage";
import { hubRefs } from "../../db/schema";
import { invoices, paymentProofs } from "./schema";
import { packagePrices, packages } from "../packages/schema";
import { profiles } from "../registration/schema";
import { screenings } from "../screening/schema";
import { nextInvoiceNumber } from "../../domain/member-number";
import { activateMembership } from "../membership/service";
import { afterMembershipActivated, hubAdminIds } from "../program/service";
import {
  assertSameHub,
  cursorOffset,
  getHub,
  hubTimezoneOf,
  latestAgreements,
  passportDataComplete,
  loadInvoiceView,
  recordAudit,
  SERVICE,
  uploadedProofs,
  invoiceView,
  type InvoiceRow,
  type MemberDeps,
} from "../../shared/data";

const lockOwnProfile = async (tx: DbOrTx, userId: string) => {
  const [row] = await tx
    .select({ p: profiles, s: screenings })
    .from(profiles)
    .leftJoin(screenings, eq(screenings.profileId, profiles.id))
    .where(eq(profiles.userId, userId))
    .for("update", { of: profiles });
  if (!row) throw new AppError("REGISTRATION_NOT_FOUND");
  return row;
};

const getOwnInvoice = async (tx: DbOrTx, userId: string, invoiceId: string) => {
  const [row] = await tx
    .select({ inv: invoices })
    .from(invoices)
    .innerJoin(profiles, eq(profiles.id, invoices.profileId))
    .where(and(eq(invoices.id, invoiceId), eq(profiles.userId, userId)))
    .for("update", { of: invoices });
  if (!row) throw new AppError("INVOICE_NOT_FOUND");
  return row.inv;
};

const assertStatus = (inv: InvoiceRow, status: InvoiceStatus) => {
  if (inv.status !== status)
    throw new AppError("INVALID_STATUS_TRANSITION", {
      extra: { status: inv.status },
    });
};

/** SOP langkah 6→9: the member picks package and period after an eligible screening and complete consents. */
export const createInvoice = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  input: CreateInvoiceRequest,
) =>
  withTransaction(deps.db, async (tx) => {
    const { p, s } = await lockOwnProfile(tx, userId);
    const eligibility =
      s?.healthStatus && s.directive
        ? eligibilityOf(s.healthStatus, s.directive)
        : null;
    if (
      p.status !== "TERVERIFIKASI" ||
      (eligibility !== "LAYAK" && eligibility !== "LAYAK_BERSYARAT")
    )
      throw new AppError("NOT_ELIGIBLE");
    if (!agreementsComplete(await latestAgreements(tx, p.id)))
      throw new AppError("AGREEMENT_INCOMPLETE");
    if (!passportDataComplete(p))
      throw new AppError("PASSPORT_DATA_INCOMPLETE");

    const [open] = await tx
      .select({ id: invoices.id })
      .from(invoices)
      .where(
        and(
          eq(invoices.profileId, p.id),
          inArray(invoices.status, [
            "MENUNGGU_PEMBAYARAN",
            "MENUNGGU_VERIFIKASI",
          ]),
        ),
      );
    if (open) throw new AppError("INVOICE_ALREADY_OPEN");

    const [pkg] = await tx
      .select()
      .from(packages)
      .where(and(eq(packages.id, input.packageId), eq(packages.active, true)));
    if (!pkg) throw new AppError("PACKAGE_NOT_FOUND");
    const [price] = await tx
      .select()
      .from(packagePrices)
      .where(
        and(
          eq(packagePrices.packageId, pkg.id),
          eq(packagePrices.period, input.period),
        ),
      );
    if (!price) throw new AppError("PRICE_NOT_AVAILABLE");

    const hub = await getHub(tx, p.hubId);
    if (!hub) throw new AppError("HUB_NOT_FOUND");
    const [inv] = await tx
      .insert(invoices)
      .values({
        invoiceNumber: await nextInvoiceNumber(tx, hub.code, hub.timezone),
        profileId: p.id,
        hubId: p.hubId,
        packageId: pkg.id,
        packageCode: pkg.code,
        packageName: pkg.name,
        period: input.period,
        price: price.price,
        discountPercent: price.discountPercent,
        total: finalPrice(price.price, price.discountPercent),
        paymentInstructions: deps.paymentInstructions,
      })
      .returning();
    await recordAudit(tx, ctx, {
      action: "invoice.created",
      entity: "tagihan",
      entityId: inv!.id,
      hubId: p.hubId,
      after: {
        invoiceNumber: inv!.invoiceNumber,
        packageCode: pkg.code,
        period: input.period,
        total: inv!.total,
      },
    });
    return invoiceView(inv!, []);
  });

export const cancelInvoice = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  invoiceId: string,
) =>
  withTransaction(deps.db, async (tx) => {
    const inv = await getOwnInvoice(tx, userId, invoiceId);
    assertStatus(inv, "MENUNGGU_PEMBAYARAN");
    const [updated] = await tx
      .update(invoices)
      .set({ status: "DIBATALKAN", cancelledAt: new Date() })
      .where(eq(invoices.id, inv.id))
      .returning();
    await recordAudit(tx, ctx, {
      action: "invoice.cancelled",
      entity: "tagihan",
      entityId: inv.id,
      hubId: inv.hubId,
    });
    return loadInvoiceView(tx, updated!);
  });

export const createProofUpload = async (
  deps: MemberDeps,
  userId: string,
  invoiceId: string,
  input: ProofUploadRequest,
) => {
  const proofId = uuidv7();
  const key = await withTransaction(deps.db, async (tx) => {
    const inv = await getOwnInvoice(tx, userId, invoiceId);
    assertStatus(inv, "MENUNGGU_PEMBAYARAN");
    const key = objectKey({
      service: SERVICE,
      hubId: inv.hubId,
      ownerId: inv.profileId,
      objectId: proofId,
    });
    await tx.insert(paymentProofs).values({
      id: proofId,
      invoiceId: inv.id,
      objectKey: key,
      fileName: input.fileName,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
    });
    return key;
  });
  const signed = await deps.storage.createUploadUrl({
    key,
    contentType: input.contentType,
  });
  return {
    proofId,
    uploadUrl: signed.url,
    method: signed.method as "PUT" | "POST",
    headers: signed.headers,
    expiresAt: signed.expiresAt.toISOString(),
  };
};

/** The file must really be in storage before the invoice waits for verification (no paid status without proof). */
export const confirmProof = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  invoiceId: string,
  proofId: string,
) =>
  withTransaction(deps.db, async (tx) => {
    const inv = await getOwnInvoice(tx, userId, invoiceId);
    assertStatus(inv, "MENUNGGU_PEMBAYARAN");
    const [proof] = await tx
      .select()
      .from(paymentProofs)
      .where(
        and(eq(paymentProofs.id, proofId), eq(paymentProofs.invoiceId, inv.id)),
      );
    if (!proof || proof.uploadedAt) throw new AppError("PROOF_NOT_FOUND");
    const stored = await deps.storage.stat(proof.objectKey);
    if (!stored || stored.sizeBytes === 0)
      throw new AppError("PROOF_NOT_UPLOADED");

    const hub = await getHub(tx, inv.hubId);
    const now = new Date();
    await tx
      .update(paymentProofs)
      .set({ uploadedAt: now, sizeBytes: stored.sizeBytes })
      .where(eq(paymentProofs.id, proof.id));
    const [updated] = await tx
      .update(invoices)
      .set({
        status: "MENUNGGU_VERIFIKASI",
        verificationDueAt: addBusinessDays(
          now,
          deps.paymentVerificationSlaDays,
          hub?.timezone ?? "Asia/Jakarta",
          deps.calendar,
        ),
      })
      .where(eq(invoices.id, inv.id))
      .returning();
    await recordAudit(tx, ctx, {
      action: "invoice.proof_uploaded",
      entity: "tagihan",
      entityId: inv.id,
      hubId: inv.hubId,
      after: { proofId: proof.id },
    });
    return loadInvoiceView(tx, updated!);
  });

const staffColumns = {
  inv: invoices,
  fullName: profiles.fullName,
  memberNumber: profiles.memberNumber,
  hubName: hubRefs.name,
  hubTimezone: hubRefs.timezone,
};

const staffRow = async (
  db: DbOrTx,
  actor: Principal,
  invoiceId: string,
  opts: { lock?: boolean } = {},
) => {
  const q = db
    .select(staffColumns)
    .from(invoices)
    .innerJoin(profiles, eq(profiles.id, invoices.profileId))
    .leftJoin(hubRefs, eq(hubRefs.hubId, invoices.hubId))
    .where(eq(invoices.id, invoiceId));
  const [row] = opts.lock ? await q.for("update", { of: invoices }) : await q;
  if (!row) throw new AppError("INVOICE_NOT_FOUND");
  assertSameHub(actor, row.inv.hubId, "INVOICE_NOT_FOUND");
  return row;
};

const staffView = async (
  deps: MemberDeps,
  db: DbOrTx,
  row: Awaited<ReturnType<typeof staffRow>>,
): Promise<StaffInvoiceView> => {
  const proofs = await uploadedProofs(db, [row.inv.id]);
  const view = invoiceView(row.inv, proofs);
  const latest = proofs.sort(
    (a, b) => b.uploadedAt!.getTime() - a.uploadedAt!.getTime(),
  )[0];
  const download = latest
    ? await deps.storage.createDownloadUrl({
        key: latest.objectKey,
        fileName: latest.fileName,
      })
    : null;
  return {
    ...view,
    fullName: row.fullName,
    memberNumber: row.memberNumber,
    hubName: row.hubName,
    hubTimezone: hubTimezoneOf(row.hubTimezone),
    proofDownloadUrl: download?.url ?? null,
  };
};

export const listInvoices = async (
  deps: MemberDeps,
  actor: Principal,
  q: { status: InvoiceStatus; cursor?: string; limit: number },
) => {
  const scope = hubScope(actor);
  if (scope && !scope.length) return { items: [], nextCursor: null };
  const offset = cursorOffset(q.cursor);
  const rows = await deps.db
    .select(staffColumns)
    .from(invoices)
    .innerJoin(profiles, eq(profiles.id, invoices.profileId))
    .leftJoin(hubRefs, eq(hubRefs.hubId, invoices.hubId))
    .where(
      and(
        eq(invoices.status, q.status),
        scope ? inArray(invoices.hubId, scope) : undefined,
      ),
    )
    .orderBy(
      q.status === "MENUNGGU_VERIFIKASI"
        ? asc(invoices.verificationDueAt)
        : desc(invoices.updatedAt),
      asc(invoices.id),
    )
    .limit(q.limit + 1)
    .offset(offset);
  return {
    items: rows
      .slice(0, q.limit)
      .map(({ inv, fullName, memberNumber, hubName, hubTimezone }) => {
        const v = invoiceView(inv, []);
        return {
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          profileId: inv.profileId,
          fullName,
          memberNumber,
          hubName,
          hubTimezone: hubTimezoneOf(hubTimezone),
          packageName: inv.packageName,
          period: inv.period,
          total: inv.total,
          status: inv.status,
          createdAt: v.createdAt,
          verificationDueAt: v.verificationDueAt,
          overdue: v.overdue,
        };
      }),
    nextCursor: rows.length > q.limit ? String(offset + q.limit) : null,
  };
};

export const getStaffInvoice = async (
  deps: MemberDeps,
  actor: Principal,
  invoiceId: string,
) => staffView(deps, deps.db, await staffRow(deps.db, actor, invoiceId));

const latestWaitingProof = async (tx: DbOrTx, invoiceId: string) => {
  const [proof] = await tx
    .select()
    .from(paymentProofs)
    .where(
      and(
        eq(paymentProofs.invoiceId, invoiceId),
        eq(paymentProofs.status, "MENUNGGU_VERIFIKASI"),
        isNotNull(paymentProofs.uploadedAt),
      ),
    )
    .orderBy(desc(paymentProofs.uploadedAt))
    .limit(1);
  return proof;
};

/** SOP langkah 9: "Jangan mengaktifkan status berbayar tanpa bukti" — LUNAS needs an uploaded, unreviewed proof. */
export const verifyInvoice = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  invoiceId: string,
) => {
  const [invoice] = await deps.db
    .select({ hubId: invoices.hubId })
    .from(invoices)
    .where(eq(invoices.id, invoiceId));
  const adminIds = invoice ? await hubAdminIds(deps, invoice.hubId) : null;
  return withTransaction(deps.db, async (tx) => {
    const row = await staffRow(tx, actor, invoiceId, { lock: true });
    if (row.inv.status === "LUNAS") return staffView(deps, tx, row);
    const proof = await latestWaitingProof(tx, row.inv.id);
    if (row.inv.status !== "MENUNGGU_VERIFIKASI" || !proof)
      throw new AppError("PROOF_REQUIRED");
    const now = new Date();
    await tx
      .update(paymentProofs)
      .set({ status: "DITERIMA", reviewedBy: actor.userId, reviewedAt: now })
      .where(eq(paymentProofs.id, proof.id));
    const [updated] = await tx
      .update(invoices)
      .set({ status: "LUNAS", paidAt: now, paidVerifiedBy: actor.userId })
      .where(eq(invoices.id, row.inv.id))
      .returning();
    await activateMembership(tx, ctx, updated!);
    await recordAudit(tx, ctx, {
      action: "invoice.paid",
      entity: "tagihan",
      entityId: row.inv.id,
      hubId: row.inv.hubId,
      before: { status: row.inv.status },
      after: { status: "LUNAS", proofId: proof.id, total: row.inv.total },
    });
    await afterMembershipActivated(tx, ctx, row.inv.profileId, adminIds);
    return staffView(deps, tx, { ...row, inv: updated! });
  });
};

export const rejectProof = async (
  deps: MemberDeps,
  ctx: ActionContext,
  actor: Principal,
  invoiceId: string,
  reason: string,
) =>
  withTransaction(deps.db, async (tx) => {
    const row = await staffRow(tx, actor, invoiceId, { lock: true });
    assertStatus(row.inv, "MENUNGGU_VERIFIKASI");
    const proof = await latestWaitingProof(tx, row.inv.id);
    if (!proof) throw new AppError("PROOF_REQUIRED");
    await tx
      .update(paymentProofs)
      .set({
        status: "DITOLAK",
        rejectionReason: reason,
        reviewedBy: actor.userId,
        reviewedAt: new Date(),
      })
      .where(eq(paymentProofs.id, proof.id));
    const [updated] = await tx
      .update(invoices)
      .set({ status: "MENUNGGU_PEMBAYARAN", verificationDueAt: null })
      .where(eq(invoices.id, row.inv.id))
      .returning();
    await recordAudit(tx, ctx, {
      action: "invoice.proof_rejected",
      entity: "tagihan",
      entityId: row.inv.id,
      hubId: row.inv.hubId,
      reason,
    });
    return staffView(deps, tx, { ...row, inv: updated! });
  });
