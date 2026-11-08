import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AGREEMENT_DOCUMENTS, AgreementType } from "@repo/contracts";
import { auditLog } from "../src/db/schema";
import { midtransTransactions } from "../src/modules/invoices/schema";
import { memberships } from "../src/modules/membership/schema";
import { setupMember } from "./helpers";

let t: Awaited<ReturnType<typeof setupMember>>;

beforeAll(async () => {
  t = await setupMember();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await t.reset();
});

const catalogue = async () => {
  const owner = await t.staff("SUPER_ADMIN_IT", []);
  const res = await t.call(
    "POST",
    "/v1/packages",
    {
      code: "MEMBERSHIP",
      name: "Membership",
      duration: "1 bulan",
      benefits: ["Coaching"],
      prices: [
        { period: "BULANAN", price: 750_000 },
        { period: "TAHUNAN", price: 9_000_000, discountPercent: 15 },
      ],
    },
    { token: owner.token },
  );
  return { owner, packageId: res.body.packageId as string };
};

/** Registered → verified → health info → Kuning → consents. */
const readyMember = async (opts: { agreements?: boolean } = {}) => {
  const m = await t.member();
  const reg = await t.registerReady(m.token);
  const admin = await t.staff("ADMIN_CRM", [t.hubA]);
  const verified = await t.call(
    "POST",
    `/v1/registrations/${reg.body.profileId}/verify`,
    t.verifyReview(),
    { token: admin.token },
  );
  await t.call(
    "PUT",
    "/v1/me/screening/health-info",
    {
      complaintsGoals: "Ingin bugar",
      medicalHistory: "-",
      medicationsAllergies: "-",
      activityLimitations: "-",
      redFlags: [],
    },
    { token: m.token },
  );
  const doctor = await t.staff("DOKTER", [t.hubA]);
  await t.call(
    "POST",
    `/v1/screenings/${verified.body.screening.screeningId}/decision`,
    {
      anamnesis: {
        complaintsGoals: "Ingin lebih bugar",
        relevantHistory: "",
        medicationsAllergies: "",
      },
      examination: "TD 130/85",
      clinicalAssessment: "Pantau tekanan darah",
      healthStatus: "KUNING",
      directive: "LANJUT_DENGAN_MONITORING",
      directiveNotes: "Pantau mingguan",
    },
    { token: doctor.token },
  );
  await t.call(
    "PUT",
    "/v1/me/passport-data",
    {
      address: "Jl. Kemang Raya No. 1, Jakarta Selatan",
      communicationPreference: "WHATSAPP",
      emergencyContactName: "Budi Santoso",
      emergencyContactRelationship: "Suami",
      emergencyContactPhone: "0813 1111 2222",
    },
    { token: m.token },
  );
  if (opts.agreements !== false) {
    await t.call(
      "POST",
      "/v1/me/agreements",
      {
        decisions: AgreementType.options.map((type) => ({
          type,
          version: AGREEMENT_DOCUMENTS[type].version,
          accepted: true,
          items: AGREEMENT_DOCUMENTS[type].items.map((i) => i.code),
        })),
      },
      { token: m.token },
    );
  }
  return { ...m, admin, profileId: reg.body.profileId as string };
};

const createInvoice = (token: string, packageId: string, period = "TAHUNAN") =>
  t.call("POST", "/v1/me/invoices", { packageId, period }, { token });

const uploadProof = async (token: string, invoiceId: string, put = true) => {
  const up = await t.call(
    "POST",
    `/v1/me/invoices/${invoiceId}/proofs/upload-url`,
    { fileName: "transfer.jpg", contentType: "image/jpeg", sizeBytes: 120_000 },
    { token },
  );
  expect(up.status).toBe(201);
  const key = new URL(up.body.uploadUrl).pathname.replace(/^\//, "");
  if (put)
    t.storage.put(key, { sizeBytes: 120_000, contentType: "image/jpeg" });
  return t.call(
    "POST",
    `/v1/me/invoices/${invoiceId}/proofs/${up.body.proofId}/confirm`,
    undefined,
    { token },
  );
};

describe("invoice and payment verification (SOP Registrasi langkah 9)", () => {
  it("snapshots the price, then needs a proof before Admin Hub can mark it paid", async () => {
    const { owner, packageId } = await catalogue();
    const m = await readyMember();

    const inv = await createInvoice(m.token, packageId);
    expect(inv.status).toBe(201);
    expect(inv.body).toMatchObject({
      invoiceNumber: expect.stringMatching(/^INV-JKT01-\d{4}-00001$/),
      status: "MENUNGGU_PEMBAYARAN",
      period: "TAHUNAN",
      price: 9_000_000,
      discountPercent: 15,
      total: 7_650_000,
      paymentInstructions: { accountNumber: "1234567890" },
    });
    const invoiceId = inv.body.invoiceId as string;
    expect((await createInvoice(m.token, packageId)).body.code).toBe(
      "INVOICE_ALREADY_OPEN",
    );

    await t.call(
      "PUT",
      `/v1/packages/${packageId}`,
      {
        code: "MEMBERSHIP",
        name: "Membership",
        duration: "1 bulan",
        benefits: ["Coaching"],
        prices: [{ period: "TAHUNAN", price: 12_000_000 }],
      },
      { token: owner.token },
    );

    const verifyEarly = await t.call(
      "POST",
      `/v1/invoices/${invoiceId}/verify`,
      undefined,
      { token: m.admin.token },
    );
    expect(verifyEarly.body.code).toBe("PROOF_REQUIRED");

    expect((await uploadProof(m.token, invoiceId, false)).body.code).toBe(
      "PROOF_NOT_UPLOADED",
    );
    const waiting = await uploadProof(m.token, invoiceId);
    expect(waiting.body.status).toBe("MENUNGGU_VERIFIKASI");
    expect(waiting.body.verificationDueAt).not.toBeNull();

    const queue = await t.call("GET", "/v1/invoices", undefined, {
      token: m.admin.token,
    });
    expect(queue.body.items).toHaveLength(1);
    expect(queue.body.items[0]).toMatchObject({
      invoiceId,
      total: 7_650_000,
      hubTimezone: "Asia/Jakarta",
    });

    const rejected = await t.call(
      "POST",
      `/v1/invoices/${invoiceId}/reject-proof`,
      { reason: "Nominal transfer tidak sesuai" },
      { token: m.admin.token },
    );
    expect(rejected.body.status).toBe("MENUNGGU_PEMBAYARAN");
    expect(rejected.body.proofs[0]).toMatchObject({
      status: "DITOLAK",
      rejectionReason: "Nominal transfer tidak sesuai",
    });

    await uploadProof(m.token, invoiceId);
    const lead = await t.staff("HUB_LEAD", [t.hubA]);
    const detail = await t.call("GET", `/v1/invoices/${invoiceId}`, undefined, {
      token: lead.token,
    });
    expect(detail.body.proofDownloadUrl).toMatch(/^memory:\/\/download\//);
    expect(detail.body.hubTimezone).toBe("Asia/Jakarta");
    const paid = await t.call(
      "POST",
      `/v1/invoices/${invoiceId}/verify`,
      undefined,
      {
        token: lead.token,
      },
    );
    expect(paid.body).toMatchObject({
      status: "LUNAS",
      total: 7_650_000,
      paymentMethod: "TRANSFER_MANUAL",
    });
    expect(paid.body.proofs.map((p: { status: string }) => p.status)).toEqual([
      "DITERIMA",
      "DITOLAK",
    ]);

    const mine = await t.call("GET", "/v1/me/registration", undefined, {
      token: m.token,
    });
    expect(mine.body.invoice).toMatchObject({ status: "LUNAS", invoiceId });

    expect(
      (
        await t.call("DELETE", `/v1/packages/${packageId}`, undefined, {
          token: owner.token,
        })
      ).status,
    ).toBe(409);
  });

  it("lets the member cancel an unpaid invoice and start again", async () => {
    const { packageId } = await catalogue();
    const m = await readyMember();
    const first = await createInvoice(m.token, packageId, "BULANAN");
    const cancelled = await t.call(
      "POST",
      `/v1/me/invoices/${first.body.invoiceId}/cancel`,
      undefined,
      { token: m.token },
    );
    expect(cancelled.body.status).toBe("DIBATALKAN");
    const second = await createInvoice(m.token, packageId, "BULANAN");
    expect(second.status).toBe(201);
    expect(second.body.invoiceNumber).toMatch(/-00002$/);
  });

  it("needs an eligible screening, complete consents and an available period", async () => {
    const { packageId } = await catalogue();
    const noConsent = await readyMember({ agreements: false });
    expect((await createInvoice(noConsent.token, packageId)).body.code).toBe(
      "AGREEMENT_INCOMPLETE",
    );
    const pending = await t.member();
    await t.register(pending.token);
    expect((await createInvoice(pending.token, packageId)).body.code).toBe(
      "NOT_ELIGIBLE",
    );

    const owner = await t.staff("SUPER_ADMIN_IT", []);
    const monthlyOnly = await t.call(
      "POST",
      "/v1/packages",
      {
        code: "PROG-12M",
        name: "Program 12 Minggu",
        duration: "12 minggu",
        benefits: ["Coaching"],
        prices: [{ period: "BULANAN", price: 1_500_000 }],
      },
      { token: owner.token },
    );
    const ready = await readyMember();
    expect(
      (await createInvoice(ready.token, monthlyOnly.body.packageId, "TAHUNAN"))
        .body.code,
    ).toBe("PRICE_NOT_AVAILABLE");
  });

  it("carries the invoice hub's own zone to staff", async () => {
    const denpasar = await t.activeMember({ hubId: t.hubB });
    const lead = await t.staff("HUB_LEAD", [t.hubB]);
    const paid = await t.call("GET", "/v1/invoices?status=LUNAS", undefined, {
      token: lead.token,
    });
    const item = paid.body.items.find(
      (i: { profileId: string }) => i.profileId === denpasar.profileId,
    );
    expect(item.hubTimezone).toBe("Asia/Makassar");
    const detail = await t.call(
      "GET",
      `/v1/invoices/${item.invoiceId}`,
      undefined,
      { token: lead.token },
    );
    expect(detail.body.hubTimezone).toBe("Asia/Makassar");
  });

  it("keeps invoices inside the hub and the member's own account", async () => {
    const { packageId } = await catalogue();
    const m = await readyMember();
    const inv = await createInvoice(m.token, packageId);
    const otherHub = await t.staff("ADMIN_CRM", [t.hubB]);
    expect(
      (
        await t.call("GET", `/v1/invoices/${inv.body.invoiceId}`, undefined, {
          token: otherHub.token,
        })
      ).status,
    ).toBe(404);
    const stranger = await t.member();
    expect(
      (
        await t.call(
          "POST",
          `/v1/me/invoices/${inv.body.invoiceId}/cancel`,
          undefined,
          {
            token: stranger.token,
          },
        )
      ).status,
    ).toBe(404);
    const doctor = await t.staff("DOKTER", [t.hubA]);
    expect(
      (await t.call("GET", "/v1/invoices", undefined, { token: doctor.token }))
        .status,
    ).toBe(403);
  });
});

describe("Midtrans payment, with transfer proof as the fallback", () => {
  const settled = {
    transaction_status: "settlement",
    gross_amount: "750000.00",
    payment_type: "bank_transfer",
  };

  const openInvoice = async () => {
    const { packageId } = await catalogue();
    const m = await readyMember();
    const inv = await createInvoice(m.token, packageId, "BULANAN");
    return { m, invoiceId: inv.body.invoiceId as string };
  };

  const pay = (token: string, invoiceId: string) =>
    t.call("POST", `/v1/me/invoices/${invoiceId}/payments`, undefined, {
      token,
    });

  const notify = (body: unknown) =>
    t.call("POST", "/v1/payments/midtrans/notification", body);

  const invoiceOf = async (token: string) =>
    (await t.call("GET", "/v1/me/registration", undefined, { token })).body
      .invoice;

  const auditActions = async () =>
    (await t.db.select({ action: auditLog.action }).from(auditLog)).map(
      (a) => a.action,
    );

  it("opens one Snap checkout and activates the membership on a signed settlement", async () => {
    const { m, invoiceId } = await openInvoice();
    const first = await pay(m.token, invoiceId);
    expect(first.status).toBe(201);
    expect(first.body.redirectUrl).toMatch(
      /^https:\/\/app\.sandbox\.midtrans\.com\//,
    );
    const orderId = first.body.orderId as string;
    expect(orderId).toMatch(/^INV-JKT01-\d{4}-00001-1$/);
    expect(t.midtrans.snapRequests[0]).toMatchObject({
      transaction_details: { order_id: orderId, gross_amount: 750_000 },
      item_details: [{ price: 750_000, quantity: 1 }],
    });
    expect((await pay(m.token, invoiceId)).body.orderId).toBe(orderId);
    expect(t.midtrans.snapRequests).toHaveLength(1);

    t.midtrans.statuses.set(orderId, { ...settled });
    const ack = await notify(t.midtrans.notification(orderId, settled));
    expect(ack).toMatchObject({ status: 200, body: { received: true } });
    expect(await invoiceOf(m.token)).toMatchObject({
      status: "LUNAS",
      paymentMethod: "MIDTRANS",
    });

    expect(
      (await notify(t.midtrans.notification(orderId, settled))).status,
    ).toBe(200);
    const periods = await t.db
      .select()
      .from(memberships)
      .where(eq(memberships.invoiceId, invoiceId));
    expect(periods).toHaveLength(1);
    expect(
      (await auditActions()).filter((a) => a === "invoice.paid"),
    ).toHaveLength(1);
  });

  it("rejects an unsigned notification and trusts the Core API over the body", async () => {
    const { m, invoiceId } = await openInvoice();
    const { orderId } = (await pay(m.token, invoiceId)).body;

    const forged = await notify(
      t.midtrans.notification(orderId, settled, { key: "SB-Mid-server-wrong" }),
    );
    expect(forged).toMatchObject({
      status: 401,
      body: { code: "PAYMENT_SIGNATURE_INVALID" },
    });

    t.midtrans.statuses.set(orderId, {
      transaction_status: "pending",
      gross_amount: "750000.00",
    });
    expect(
      (await notify(t.midtrans.notification(orderId, settled))).status,
    ).toBe(200);
    expect((await invoiceOf(m.token)).status).toBe("MENUNGGU_PEMBAYARAN");
  });

  it("never marks paid when Midtrans settled a different amount", async () => {
    const { m, invoiceId } = await openInvoice();
    const { orderId } = (await pay(m.token, invoiceId)).body;
    const short = { ...settled, gross_amount: "1000.00" };
    t.midtrans.statuses.set(orderId, short);
    await notify(t.midtrans.notification(orderId, short));
    expect((await invoiceOf(m.token)).status).toBe("MENUNGGU_PEMBAYARAN");
    expect(await auditActions()).toContain("invoice.midtrans_amount_mismatch");
  });

  it("syncs after Snap closes and starts a new order after an expiry", async () => {
    const { m, invoiceId } = await openInvoice();
    const { orderId } = (await pay(m.token, invoiceId)).body;
    t.midtrans.statuses.set(orderId, {
      transaction_status: "expire",
      gross_amount: "750000.00",
    });
    const synced = await t.call(
      "POST",
      `/v1/me/invoices/${invoiceId}/payments/sync`,
      undefined,
      { token: m.token },
    );
    expect(synced.body.status).toBe("MENUNGGU_PEMBAYARAN");
    expect((await pay(m.token, invoiceId)).body.orderId).toMatch(/-2$/);

    const retry = t.midtrans.snapRequests[1]!.transaction_details.order_id;
    t.midtrans.statuses.set(retry, { ...settled });
    const paid = await t.call(
      "POST",
      `/v1/me/invoices/${invoiceId}/payments/sync`,
      undefined,
      { token: m.token },
    );
    expect(paid.body).toMatchObject({
      status: "LUNAS",
      paymentMethod: "MIDTRANS",
    });
  });

  it("keeps the transfer proof path and fails over when Snap is down", async () => {
    const { m, invoiceId } = await openInvoice();
    t.midtrans.state.snapDown = true;
    expect((await pay(m.token, invoiceId)).body.code).toBe(
      "PAYMENT_GATEWAY_UNAVAILABLE",
    );
    t.midtrans.state.snapDown = false;
    expect((await pay(m.token, invoiceId)).body.orderId).toMatch(/-2$/);
    expect((await uploadProof(m.token, invoiceId)).body.status).toBe(
      "MENUNGGU_VERIFIKASI",
    );
  });

  it("expires the checkout on cancel, and refuses the cancel once Midtrans settled", async () => {
    const { m, invoiceId } = await openInvoice();
    const { orderId } = (await pay(m.token, invoiceId)).body;
    t.midtrans.statuses.set(orderId, { ...settled });
    const refused = await t.call(
      "POST",
      `/v1/me/invoices/${invoiceId}/cancel`,
      undefined,
      { token: m.token },
    );
    expect(refused.body.code).toBe("INVALID_STATUS_TRANSITION");
    expect(t.midtrans.expired).toEqual([orderId]);
    expect((await invoiceOf(m.token)).status).toBe("LUNAS");
  });

  it("flags a settlement that arrives after the invoice was cancelled for refund", async () => {
    const { m, invoiceId } = await openInvoice();
    const { orderId } = (await pay(m.token, invoiceId)).body;
    const cancelled = await t.call(
      "POST",
      `/v1/me/invoices/${invoiceId}/cancel`,
      undefined,
      { token: m.token },
    );
    expect(cancelled.body.status).toBe("DIBATALKAN");

    t.midtrans.statuses.set(orderId, { ...settled });
    expect(
      (await notify(t.midtrans.notification(orderId, settled))).status,
    ).toBe(200);
    expect(
      await t.db
        .select()
        .from(memberships)
        .where(eq(memberships.invoiceId, invoiceId)),
    ).toHaveLength(0);
    expect(await auditActions()).toContain("invoice.refund_needed");
  });

  it("shows the open checkout and refuses a second tap while Snap answers", async () => {
    const { m, invoiceId } = await openInvoice();
    let inFlight: Awaited<ReturnType<typeof pay>> | undefined;
    t.midtrans.state.whileSnap = async () => {
      inFlight = await pay(m.token, invoiceId);
    };
    const first = await pay(m.token, invoiceId);
    expect(inFlight?.body.code).toBe("IDEMPOTENCY_IN_PROGRESS");
    expect((await invoiceOf(m.token)).onlinePayment).toMatchObject({
      orderId: first.body.orderId,
    });
  });

  it("never hands out a checkout for an invoice cancelled while Snap answered", async () => {
    const { m, invoiceId } = await openInvoice();
    t.midtrans.state.whileSnap = () =>
      t.call("POST", `/v1/me/invoices/${invoiceId}/cancel`, undefined, {
        token: m.token,
      });
    expect((await pay(m.token, invoiceId)).body.code).toBe(
      "INVALID_STATUS_TRANSITION",
    );
    expect(await invoiceOf(m.token)).toBeNull();
  });

  it("expires open checkouts when a transfer proof is sent, not when the upload is missing", async () => {
    const { m, invoiceId } = await openInvoice();
    const { orderId } = (await pay(m.token, invoiceId)).body;
    expect((await uploadProof(m.token, invoiceId, false)).body.code).toBe(
      "PROOF_NOT_UPLOADED",
    );
    expect(t.midtrans.expired).toEqual([]);
    t.midtrans.state.snapDown = true;
    expect((await uploadProof(m.token, invoiceId)).body).toMatchObject({
      status: "MENUNGGU_VERIFIKASI",
      onlinePayment: null,
    });
    expect(t.midtrans.expired).toEqual([orderId]);
  });

  it("settles online while a proof waits, closes the proof and flags the transfer for refund", async () => {
    const { m, invoiceId } = await openInvoice();
    const { orderId } = (await pay(m.token, invoiceId)).body;
    t.midtrans.statuses.set(orderId, {
      transaction_status: "pending",
      gross_amount: "750000.00",
    });
    expect((await uploadProof(m.token, invoiceId)).body.status).toBe(
      "MENUNGGU_VERIFIKASI",
    );
    t.midtrans.statuses.set(orderId, { ...settled });
    await notify(t.midtrans.notification(orderId, settled));

    const invoice = await invoiceOf(m.token);
    expect(invoice).toMatchObject({
      status: "LUNAS",
      paymentMethod: "MIDTRANS",
    });
    expect(invoice.proofs[0]).toMatchObject({ status: "DITOLAK" });
    expect(await auditActions()).toContain("invoice.refund_needed");
  });

  it("flags a settlement on an invoice already paid by transfer", async () => {
    const { m, invoiceId } = await openInvoice();
    const { orderId } = (await pay(m.token, invoiceId)).body;
    await t.db
      .update(midtransTransactions)
      .set({ status: "GAGAL" })
      .where(eq(midtransTransactions.orderId, orderId));
    t.midtrans.state.snapDown = true;
    await uploadProof(m.token, invoiceId);
    await t.call("POST", `/v1/invoices/${invoiceId}/verify`, undefined, {
      token: m.admin.token,
    });

    t.midtrans.statuses.set(orderId, { ...settled });
    await notify(t.midtrans.notification(orderId, settled));
    expect(await invoiceOf(m.token)).toMatchObject({
      status: "LUNAS",
      paymentMethod: "TRANSFER_MANUAL",
    });
    expect(await auditActions()).toContain("invoice.refund_needed");
  });

  it("keeps a challenged card pending and records a chargeback after settlement", async () => {
    const { m, invoiceId } = await openInvoice();
    const { orderId } = (await pay(m.token, invoiceId)).body;
    const challenged = {
      transaction_status: "capture",
      fraud_status: "challenge",
      gross_amount: "750000.00",
    };
    t.midtrans.statuses.set(orderId, challenged);
    await notify(t.midtrans.notification(orderId, challenged));
    expect((await invoiceOf(m.token)).status).toBe("MENUNGGU_PEMBAYARAN");

    const accepted = { ...challenged, fraud_status: "accept" };
    t.midtrans.statuses.set(orderId, accepted);
    await notify(t.midtrans.notification(orderId, accepted));
    expect((await invoiceOf(m.token)).status).toBe("LUNAS");

    const chargeback = { ...challenged, transaction_status: "chargeback" };
    t.midtrans.statuses.set(orderId, chargeback);
    await notify(t.midtrans.notification(orderId, chargeback));
    expect(await auditActions()).toContain("invoice.midtrans_reversed");
    expect((await invoiceOf(m.token)).status).toBe("LUNAS");
  });

  it("keeps another member's invoice out of reach", async () => {
    const { invoiceId } = await openInvoice();
    const stranger = await t.member();
    expect((await pay(stranger.token, invoiceId)).status).toBe(404);
  });
});
