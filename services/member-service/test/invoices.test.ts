import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AGREEMENT_DOCUMENTS, AgreementType } from "@repo/contracts";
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
    expect(paid.body).toMatchObject({ status: "LUNAS", total: 7_650_000 });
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
