import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  AGREEMENT_DOCUMENTS,
  AgreementType,
  ONBOARDING_GUIDE,
} from "@repo/contracts";
import { membershipEndDate } from "../src/services/membership";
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

const passportData = {
  address: "Jl. Kemang Raya No. 1, Jakarta Selatan",
  communicationPreference: "WHATSAPP",
  emergencyContactName: "Budi Santoso",
  emergencyContactRelationship: "Suami",
  emergencyContactPhone: "0813 1111 2222",
};

/** Verified → Kuning → consents, optionally with passport data; plus a package to buy. */
const consentedMember = async (opts: { passportData?: boolean } = {}) => {
  const owner = await t.staff("SUPER_ADMIN_IT", []);
  const pkg = await t.call(
    "POST",
    "/v1/packages",
    {
      code: `PKG-${Math.floor(Math.random() * 1e6)}`,
      name: "Membership",
      duration: "1 bulan",
      benefits: ["Coaching"],
      prices: [{ period: "BULANAN", price: 750_000 }],
    },
    { token: owner.token },
  );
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
      examination: "TD 120/80",
      clinicalAssessment: "Sehat",
      healthStatus: "HIJAU",
      directive: "LANJUT_ASESMEN",
    },
    { token: doctor.token },
  );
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
  if (opts.passportData !== false)
    await t.call("PUT", "/v1/me/passport-data", passportData, {
      token: m.token,
    });
  return {
    ...m,
    admin,
    profileId: reg.body.profileId as string,
    packageId: pkg.body.packageId as string,
  };
};

const payInFull = async (m: Awaited<ReturnType<typeof consentedMember>>) => {
  const inv = await t.call(
    "POST",
    "/v1/me/invoices",
    { packageId: m.packageId, period: "BULANAN" },
    { token: m.token },
  );
  const up = await t.call(
    "POST",
    `/v1/me/invoices/${inv.body.invoiceId}/proofs/upload-url`,
    { fileName: "transfer.jpg", contentType: "image/jpeg", sizeBytes: 1000 },
    { token: m.token },
  );
  t.storage.put(new URL(up.body.uploadUrl).pathname.slice(1), {
    sizeBytes: 1000,
    contentType: "image/jpeg",
  });
  await t.call(
    "POST",
    `/v1/me/invoices/${inv.body.invoiceId}/proofs/${up.body.proofId}/confirm`,
    undefined,
    { token: m.token },
  );
  return t.call(
    "POST",
    `/v1/invoices/${inv.body.invoiceId}/verify`,
    undefined,
    {
      token: m.admin.token,
    },
  );
};

describe("activation and Paspor Sehat (SOP Registrasi langkah 10)", () => {
  it("computes the last day of the period", () => {
    expect(membershipEndDate("2026-10-13", "BULANAN")).toBe("2026-11-12");
    expect(membershipEndDate("2026-01-31", "BULANAN")).toBe("2026-02-27");
    expect(membershipEndDate("2026-10-13", "TAHUNAN")).toBe("2027-10-12");
  });

  it("needs the member's passport data before an invoice", async () => {
    const m = await consentedMember({ passportData: false });
    const res = await t.call(
      "POST",
      "/v1/me/invoices",
      { packageId: m.packageId, period: "BULANAN" },
      { token: m.token },
    );
    expect(res.body.code).toBe("PASSPORT_DATA_INCOMPLETE");
    const saved = await t.call("PUT", "/v1/me/passport-data", passportData, {
      token: m.token,
    });
    expect(saved.body).toMatchObject({
      passportDataComplete: true,
      communicationPreference: "WHATSAPP",
      emergencyContact: { name: "Budi Santoso", phone: "+6281311112222" },
    });
  });

  it("activates the membership and issues the passport when the invoice is paid", async () => {
    const m = await consentedMember();
    const paid = await payInFull(m);
    expect(paid.body.status).toBe("LUNAS");

    const mine = await t.call("GET", "/v1/me/registration", undefined, {
      token: m.token,
    });
    const membership = mine.body.membership;
    expect(membership).toMatchObject({
      status: "AKTIF",
      packageName: "Membership",
      period: "BULANAN",
      coach: null,
      passportNumber: expect.stringMatching(/^PS-JKT01-\d{4}-00001$/),
    });
    expect(membership.endDate).toBe(
      membershipEndDate(membership.startDate, "BULANAN"),
    );

    const print = await t.call(
      "GET",
      `/v1/passports/${membership.passportId}`,
      undefined,
      { token: m.admin.token },
    );
    expect(print.body).toMatchObject({
      passportNumber: membership.passportNumber,
      fullName: "Siti Rahmawati",
      address: passportData.address,
      healthStatus: "HIJAU",
      directive: "LANJUT_ASESMEN",
      coachName: null,
    });
    expect(print.body).not.toHaveProperty("directiveNotes");
  });

  it("lets Admin Hub assign a Health Coach of the same hub", async () => {
    const m = await consentedMember();
    await payInFull(m);
    const coachId = randomUUID();
    t.coaches.push(
      {
        userId: coachId,
        name: "Health Coach JKT01",
        email: "c@x",
        hubId: t.hubA,
      },
      { userId: randomUUID(), name: "Coach DPS", email: "d@x", hubId: t.hubB },
    );
    const lead = await t.staff("HUB_LEAD", [t.hubA]);
    const coaches = await t.call(
      "GET",
      `/v1/coaches?hubId=${t.hubA}`,
      undefined,
      {
        token: lead.token,
      },
    );
    expect(coaches.body.items.map((c: { name: string }) => c.name)).toEqual([
      "Health Coach JKT01",
    ]);

    const mine = await t.call("GET", "/v1/me/registration", undefined, {
      token: m.token,
    });
    const membershipId = mine.body.membership.membershipId;
    const wrongHub = await t.call(
      "PUT",
      `/v1/memberships/${membershipId}/coach`,
      { coachUserId: t.coaches[1]!.userId },
      { token: lead.token },
    );
    expect(wrongHub.body.code).toBe("COACH_NOT_FOUND");
    const assigned = await t.call(
      "PUT",
      `/v1/memberships/${membershipId}/coach`,
      { coachUserId: coachId },
      { token: lead.token },
    );
    expect(assigned.body.membership.coach).toEqual({
      userId: coachId,
      name: "Health Coach JKT01",
    });

    const otherHub = await t.staff("ADMIN_CRM", [t.hubB]);
    expect(
      (
        await t.call(
          "GET",
          `/v1/passports/${mine.body.membership.passportId}`,
          undefined,
          { token: otherHub.token },
        )
      ).status,
    ).toBe(404);
  });

  it("records the member's onboarding once (SOP Registrasi langkah 12)", async () => {
    const m = await consentedMember();
    const notYet = await t.call(
      "POST",
      "/v1/me/onboarding",
      { version: ONBOARDING_GUIDE.version },
      { token: m.token },
    );
    expect(notYet.body.code).toBe("MEMBERSHIP_NOT_ACTIVE");

    await payInFull(m);
    const outdated = await t.call(
      "POST",
      "/v1/me/onboarding",
      { version: "LAMA" },
      { token: m.token },
    );
    expect(outdated.status).toBe(400);
    const done = await t.call(
      "POST",
      "/v1/me/onboarding",
      { version: ONBOARDING_GUIDE.version },
      { token: m.token },
    );
    const completedAt = done.body.membership.onboardingCompletedAt;
    expect(completedAt).not.toBeNull();
    const again = await t.call(
      "POST",
      "/v1/me/onboarding",
      { version: ONBOARDING_GUIDE.version },
      { token: m.token },
    );
    expect(again.body.membership.onboardingCompletedAt).toBe(completedAt);

    const staffView = await t.call(
      "GET",
      `/v1/registrations/${m.profileId}`,
      undefined,
      { token: m.admin.token },
    );
    expect(staffView.body.membership.onboardingCompletedAt).toBe(completedAt);
  });
});
