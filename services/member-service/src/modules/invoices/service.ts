import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import {
  agreementsComplete,
  eligibilityOf,
  finalPrice,
  type CreateInvoiceRequest,
  type InvoiceStatus,
  type MidtransNotification,
  type MidtransPaymentResponse,
  type PaymentMethod,
  type ProofUploadRequest,
  type StaffInvoiceView,
} from "@repo/contracts";
import {
  addBusinessDays,
  AppError,
  hubScope,
  systemContext,
  uuidv7,
  withTransaction,
  type ActionContext,
  type DbOrTx,
  type Principal,
  type Tx,
} from "@repo/service-kit";
import { objectKey } from "@repo/storage";
import { hubRefs } from "../../db/schema";
import type { MidtransGateway, MidtransStatus } from "./midtrans";
import { invoices, midtransTransactions, paymentProofs } from "./schema";
import { packagePrices, packages } from "../packages/schema";
import { profiles } from "../registration/schema";
import { screenings } from "../screening/schema";
import { nextInvoiceNumber } from "../../domain/member-number";
import { activateMembership } from "../membership/service";
import {
  NOTIFICATION_COPY,
  notify,
  requireStaff,
} from "../notifications/service";
import { afterMembershipActivated, hubAdminIds } from "../program/service";
import {
  assertSameHub,
  cursorOffset,
  getHub,
  hubTimezoneOf,
  latestAgreements,
  passportDataComplete,
  loadInvoiceView,
  openCheckout,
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
) => {
  await withTransaction(deps.db, async (tx) =>
    assertStatus(
      await getOwnInvoice(tx, userId, invoiceId),
      "MENUNGGU_PEMBAYARAN",
    ),
  );
  await stopOpenCheckouts(deps, userId, invoiceId, ctx.requestId);
  return withTransaction(deps.db, async (tx) => {
    const inv = await getOwnInvoice(tx, userId, invoiceId);
    assertStatus(inv, "MENUNGGU_PEMBAYARAN");
    const [updated] = await tx
      .update(invoices)
      .set({ status: "DIBATALKAN", cancelledAt: new Date() })
      .where(eq(invoices.id, inv.id))
      .returning();
    await tx
      .update(midtransTransactions)
      .set({ status: "GAGAL" })
      .where(
        and(
          eq(midtransTransactions.invoiceId, inv.id),
          eq(midtransTransactions.status, "MENUNGGU"),
        ),
      );
    await recordAudit(tx, ctx, {
      action: "invoice.cancelled",
      entity: "tagihan",
      entityId: inv.id,
      hubId: inv.hubId,
    });
    return loadInvoiceView(tx, updated!);
  });
};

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
const storedProof = async (
  deps: MemberDeps,
  tx: DbOrTx,
  userId: string,
  invoiceId: string,
  proofId: string,
) => {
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
  return { inv, proof, stored };
};

export const confirmProof = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  invoiceId: string,
  proofId: string,
) => {
  await withTransaction(deps.db, (tx) =>
    storedProof(deps, tx, userId, invoiceId, proofId),
  );
  await stopOpenCheckouts(deps, userId, invoiceId, ctx.requestId);
  return withTransaction(deps.db, async (tx) => {
    const { inv, proof, stored } = await storedProof(
      deps,
      tx,
      userId,
      invoiceId,
      proofId,
    );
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
};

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
  const view = invoiceView(row.inv, proofs, await openCheckout(db, row.inv.id));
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

/** One paid path for both methods: the membership period and passport are created in the same transaction. */
const markInvoicePaid = async (
  tx: Tx,
  ctx: ActionContext,
  inv: InvoiceRow,
  adminIds: string[] | null,
  paid: {
    method: PaymentMethod;
    verifiedBy: string | null;
    evidence: Record<string, unknown>;
  },
) => {
  const [updated] = await tx
    .update(invoices)
    .set({
      status: "LUNAS",
      paidAt: new Date(),
      paidVerifiedBy: paid.verifiedBy,
      paymentMethod: paid.method,
    })
    .where(eq(invoices.id, inv.id))
    .returning();
  await activateMembership(tx, ctx, updated!);
  await recordAudit(tx, ctx, {
    action: "invoice.paid",
    entity: "tagihan",
    entityId: inv.id,
    hubId: inv.hubId,
    before: { status: inv.status },
    after: {
      status: "LUNAS",
      method: paid.method,
      total: inv.total,
      ...paid.evidence,
    },
  });
  await afterMembershipActivated(tx, ctx, inv.profileId, adminIds);
  return updated!;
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
    await tx
      .update(paymentProofs)
      .set({
        status: "DITERIMA",
        reviewedBy: actor.userId,
        reviewedAt: new Date(),
      })
      .where(eq(paymentProofs.id, proof.id));
    const updated = await markInvoicePaid(tx, ctx, row.inv, adminIds, {
      method: "TRANSFER_MANUAL",
      verifiedBy: actor.userId,
      evidence: { proofId: proof.id },
    });
    return staffView(deps, tx, { ...row, inv: updated });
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

const MIDTRANS_EXPIRY_MINUTES = 24 * 60;
const MIDTRANS_REUSE_MARGIN_MS = 15 * 60_000;
const SNAP_IN_FLIGHT_MS = 30_000;
const PAID_ONLINE_REASON =
  "Tagihan sudah lunas melalui pembayaran online; transfer ini dikembalikan oleh Finance.";

const requireMidtrans = (deps: MemberDeps) => {
  if (!deps.midtrans) throw new AppError("PAYMENT_GATEWAY_UNAVAILABLE");
  return deps.midtrans;
};

type Attempt = typeof midtransTransactions.$inferSelect;

const openAttempts = (db: DbOrTx, userId: string, invoiceId: string) =>
  db
    .select({ t: midtransTransactions })
    .from(midtransTransactions)
    .innerJoin(invoices, eq(invoices.id, midtransTransactions.invoiceId))
    .innerJoin(profiles, eq(profiles.id, invoices.profileId))
    .where(
      and(
        eq(midtransTransactions.invoiceId, invoiceId),
        eq(profiles.userId, userId),
        eq(midtransTransactions.status, "MENUNGGU"),
        isNotNull(midtransTransactions.snapToken),
      ),
    );

const paymentResponse = (t: Attempt): MidtransPaymentResponse => ({
  orderId: t.orderId,
  token: t.snapToken!,
  redirectUrl: t.redirectUrl!,
  expiresAt: t.expiresAt.toISOString(),
});

/** Locks the invoice, then reuses an open checkout or records a new attempt to hand to Snap. */
const prepareAttempt = (
  deps: MemberDeps,
  midtrans: MidtransGateway,
  userId: string,
  invoiceId: string,
) =>
  withTransaction(deps.db, async (tx) => {
    const inv = await getOwnInvoice(tx, userId, invoiceId);
    assertStatus(inv, "MENUNGGU_PEMBAYARAN");
    const attempts = await tx
      .select()
      .from(midtransTransactions)
      .where(eq(midtransTransactions.invoiceId, inv.id));
    const now = Date.now();
    const open = attempts.find(
      (a) =>
        a.status === "MENUNGGU" &&
        a.snapToken &&
        a.grossAmount === inv.total &&
        a.expiresAt.getTime() - now > MIDTRANS_REUSE_MARGIN_MS,
    );
    if (open) return { reused: true as const, attempt: open };
    const unsent = attempts.filter(
      (a) => a.status === "MENUNGGU" && !a.snapToken,
    );
    if (unsent.some((a) => now - a.createdAt.getTime() < SNAP_IN_FLIGHT_MS))
      throw new AppError("IDEMPOTENCY_IN_PROGRESS");
    if (unsent.length)
      await tx
        .update(midtransTransactions)
        .set({ status: "GAGAL" })
        .where(
          inArray(
            midtransTransactions.id,
            unsent.map((a) => a.id),
          ),
        );
    const [profile] = await tx
      .select({ fullName: profiles.fullName })
      .from(profiles)
      .where(eq(profiles.id, inv.profileId));
    const [attempt] = await tx
      .insert(midtransTransactions)
      .values({
        invoiceId: inv.id,
        orderId: midtrans.orderId(inv.invoiceNumber, attempts.length + 1),
        grossAmount: inv.total,
        expiresAt: new Date(now + MIDTRANS_EXPIRY_MINUTES * 60_000),
      })
      .returning();
    return {
      reused: false as const,
      inv,
      attempt: attempt!,
      customerName: profile?.fullName ?? "",
    };
  });

/** Opens (or reuses) a Snap checkout; the Snap call runs outside the invoice lock, like the proof upload URL. */
export const createMidtransPayment = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  invoiceId: string,
) => {
  const midtrans = requireMidtrans(deps);
  const prepared = await prepareAttempt(deps, midtrans, userId, invoiceId);
  if (prepared.reused) return paymentResponse(prepared.attempt);
  const { inv, attempt, customerName } = prepared;
  const snap = await midtrans
    .createSnap({
      orderId: attempt.orderId,
      grossAmount: attempt.grossAmount,
      item: { id: inv.packageCode, name: `${inv.packageName} ${inv.period}` },
      customerName,
      expiryMinutes: MIDTRANS_EXPIRY_MINUTES,
    })
    .catch(async (err: unknown) => {
      await deps.db
        .update(midtransTransactions)
        .set({ status: "GAGAL" })
        .where(eq(midtransTransactions.id, attempt.id));
      throw err;
    });
  // A cancel or a proof can land while Snap answers; the checkout is then never handed out, so it cannot be paid.
  const started = await withTransaction(deps.db, async (tx) => {
    const current = await getOwnInvoice(tx, userId, invoiceId);
    const [row] = await tx
      .select({ status: midtransTransactions.status })
      .from(midtransTransactions)
      .where(eq(midtransTransactions.id, attempt.id));
    if (current.status !== "MENUNGGU_PEMBAYARAN" || row?.status !== "MENUNGGU")
      return null;
    const [saved] = await tx
      .update(midtransTransactions)
      .set({ snapToken: snap.token, redirectUrl: snap.redirectUrl })
      .where(eq(midtransTransactions.id, attempt.id))
      .returning();
    await recordAudit(tx, ctx, {
      action: "invoice.midtrans_started",
      entity: "tagihan",
      entityId: inv.id,
      hubId: inv.hubId,
      after: { orderId: attempt.orderId, total: attempt.grossAmount },
    });
    return paymentResponse(saved!);
  });
  if (!started) throw new AppError("INVALID_STATUS_TRANSITION");
  return started;
};

type Settling = { t: Attempt; inv: InvoiceRow };

/** Money arrived twice (or after a cancel): staff are told in the same transaction so Finance can refund it. */
const flagRefund = async (
  tx: Tx,
  ctx: ActionContext,
  deps: MemberDeps,
  row: Settling,
  adminIds: string[] | null,
  refund: PaymentMethod,
) => {
  deps.logger.error(
    { orderId: row.t.orderId, refund },
    "payment needs a refund",
  );
  await recordAudit(tx, ctx, {
    action: "invoice.refund_needed",
    entity: "tagihan",
    entityId: row.inv.id,
    hubId: row.inv.hubId,
    after: {
      refund,
      orderId: row.t.orderId,
      invoiceStatus: row.inv.status,
      total: row.inv.total,
    },
  });
  await notify(tx, ctx, {
    userIds: requireStaff(adminIds),
    hubId: row.inv.hubId,
    type: "PEMBAYARAN_PERLU_REFUND",
    copy: NOTIFICATION_COPY.PEMBAYARAN_PERLU_REFUND(),
    target: null,
  });
};

const settle = async (
  tx: Tx,
  ctx: ActionContext,
  deps: MemberDeps,
  row: Settling,
  status: MidtransStatus,
  adminIds: string[] | null,
) => {
  if (
    status.grossAmount !== row.t.grossAmount ||
    row.t.grossAmount !== row.inv.total
  ) {
    deps.logger.error({ orderId: row.t.orderId }, "midtrans amount mismatch");
    await tx
      .update(midtransTransactions)
      .set({ status: "GAGAL" })
      .where(eq(midtransTransactions.id, row.t.id));
    await recordAudit(tx, ctx, {
      action: "invoice.midtrans_amount_mismatch",
      entity: "tagihan",
      entityId: row.inv.id,
      hubId: row.inv.hubId,
      after: {
        orderId: row.t.orderId,
        grossAmount: status.grossAmount,
        total: row.inv.total,
      },
    });
    return;
  }
  await tx
    .update(midtransTransactions)
    .set({ status: "BERHASIL" })
    .where(eq(midtransTransactions.id, row.t.id));
  if (row.inv.status === "LUNAS" || row.inv.status === "DIBATALKAN")
    return flagRefund(tx, ctx, deps, row, adminIds, "MIDTRANS");
  await markInvoicePaid(tx, ctx, row.inv, adminIds, {
    method: "MIDTRANS",
    verifiedBy: null,
    evidence: { orderId: row.t.orderId, paymentType: status.paymentType },
  });
  if (row.inv.status !== "MENUNGGU_VERIFIKASI") return;
  await tx
    .update(paymentProofs)
    .set({
      status: "DITOLAK",
      rejectionReason: PAID_ONLINE_REASON,
      reviewedAt: new Date(),
    })
    .where(
      and(
        eq(paymentProofs.invoiceId, row.inv.id),
        eq(paymentProofs.status, "MENUNGGU_VERIFIKASI"),
      ),
    );
  await flagRefund(tx, ctx, deps, row, adminIds, "TRANSFER_MANUAL");
};

/** A refund or chargeback after settlement keeps the membership, but is recorded for staff to follow up. */
const recordAfterSettlement = async (
  tx: Tx,
  ctx: ActionContext,
  deps: MemberDeps,
  row: Settling,
  status: MidtransStatus,
) => {
  if (status.transactionStatus === row.t.midtransStatus) return;
  await tx
    .update(midtransTransactions)
    .set({ midtransStatus: status.transactionStatus, lastStatusAt: new Date() })
    .where(eq(midtransTransactions.id, row.t.id));
  if (status.outcome === "PAID") return;
  deps.logger.error(
    { orderId: row.t.orderId, status: status.transactionStatus },
    "midtrans payment reversed after settlement",
  );
  await recordAudit(tx, ctx, {
    action: "invoice.midtrans_reversed",
    entity: "tagihan",
    entityId: row.inv.id,
    hubId: row.inv.hubId,
    after: { orderId: row.t.orderId, status: status.transactionStatus },
  });
};

/** The webhook is only a hint: the status is always re-read from the Core API before anything changes. */
const applyMidtransStatus = async (
  deps: MemberDeps,
  midtrans: MidtransGateway,
  orderId: string,
  requestId?: string,
) => {
  const [known] = await deps.db
    .select({ hubId: invoices.hubId })
    .from(midtransTransactions)
    .innerJoin(invoices, eq(invoices.id, midtransTransactions.invoiceId))
    .where(eq(midtransTransactions.orderId, orderId));
  if (!known) {
    deps.logger.warn({ orderId }, "midtrans status for an unknown order");
    return;
  }
  const status = await midtrans.status(orderId);
  if (!status) return;
  const adminIds =
    status.outcome === "PAID" ? await hubAdminIds(deps, known.hubId) : null;
  const ctx = systemContext(SERVICE, requestId);
  const apply = withTransaction(deps.db, async (tx) => {
    const [row] = await tx
      .select({ t: midtransTransactions, inv: invoices })
      .from(midtransTransactions)
      .innerJoin(invoices, eq(invoices.id, midtransTransactions.invoiceId))
      .where(eq(midtransTransactions.orderId, orderId))
      .for("update", { of: invoices });
    if (!row) return;
    if (row.t.status === "BERHASIL")
      return recordAfterSettlement(tx, ctx, deps, row, status);
    await tx
      .update(midtransTransactions)
      .set({
        status: status.outcome === "FAILED" ? "GAGAL" : row.t.status,
        midtransStatus: status.transactionStatus,
        paymentType: status.paymentType,
        midtransTransactionId: status.transactionId,
        lastStatusAt: new Date(),
      })
      .where(eq(midtransTransactions.id, row.t.id));
    if (status.outcome === "PAID")
      await settle(tx, ctx, deps, row, status, adminIds);
  });
  if (status.outcome !== "PAID") return apply;
  return apply.catch((err: unknown) => {
    deps.logger.error({ err, orderId }, "midtrans settlement not applied");
    throw err;
  });
};

export const handleMidtransNotification = async (
  deps: MemberDeps,
  notification: MidtransNotification,
  requestId?: string,
) => {
  const midtrans = requireMidtrans(deps);
  if (!midtrans.verifySignature(notification))
    throw new AppError("PAYMENT_SIGNATURE_INVALID");
  await applyMidtransStatus(deps, midtrans, notification.order_id, requestId);
  return { received: true as const };
};

/** Called by the app when the Snap page closes, so a missed or late webhook does not leave the member waiting. */
export const syncMidtransPayment = async (
  deps: MemberDeps,
  userId: string,
  invoiceId: string,
  requestId?: string,
) => {
  const midtrans = requireMidtrans(deps);
  for (const { t } of await openAttempts(deps.db, userId, invoiceId))
    await applyMidtransStatus(deps, midtrans, t.orderId, requestId);
  return withTransaction(deps.db, async (tx) =>
    loadInvoiceView(tx, await getOwnInvoice(tx, userId, invoiceId)),
  );
};

/**
 * Before a cancel or a transfer proof, open checkouts are expired so the member cannot pay twice. Best effort:
 * when Midtrans is down the fallback still works, and a late settlement is flagged for refund instead.
 */
const stopOpenCheckouts = async (
  deps: MemberDeps,
  userId: string,
  invoiceId: string,
  requestId?: string,
) => {
  const midtrans = deps.midtrans;
  if (!midtrans) return;
  for (const { t } of await openAttempts(deps.db, userId, invoiceId)) {
    try {
      await midtrans.expire(t.orderId);
      await applyMidtransStatus(deps, midtrans, t.orderId, requestId);
    } catch (err) {
      deps.logger.warn(
        { err, orderId: t.orderId },
        "could not expire midtrans checkout",
      );
    }
  }
};
