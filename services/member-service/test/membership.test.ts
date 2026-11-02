import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ONBOARDING_GUIDE } from "@repo/contracts";
import { membershipEndDate } from "../src/modules/membership/service";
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

describe("activation and Paspor Sehat (SOP Registrasi langkah 10)", () => {
  it("computes the last day of the period", () => {
    expect(membershipEndDate("2026-10-13", "BULANAN")).toBe("2026-11-12");
    expect(membershipEndDate("2026-01-31", "BULANAN")).toBe("2026-02-27");
    expect(membershipEndDate("2026-10-13", "TAHUNAN")).toBe("2027-10-12");
  });

  it("needs the member's passport data before an invoice", async () => {
    const m = await t.consentedMember({ passportData: false });
    const res = await t.call(
      "POST",
      "/v1/me/invoices",
      { packageId: m.packageId, period: "BULANAN" },
      { token: m.token },
    );
    expect(res.body.code).toBe("PASSPORT_DATA_INCOMPLETE");
    const saved = await t.call("PUT", "/v1/me/passport-data", t.passportData, {
      token: m.token,
    });
    expect(saved.body).toMatchObject({
      passportDataComplete: true,
      communicationPreference: "WHATSAPP",
      emergencyContact: { name: "Budi Santoso", phone: "+6281311112222" },
    });
  });

  it("activates the membership and issues the passport when the invoice is paid", async () => {
    const m = await t.consentedMember();
    const paid = await t.payInFull(m);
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
      address: t.passportData.address,
      healthStatus: "HIJAU",
      directive: "LANJUT_ASESMEN",
      coachName: null,
    });
    expect(print.body).not.toHaveProperty("directiveNotes");
  });

  it("lists the hub's Health Coaches and leaves the choice to the member", async () => {
    const m = await t.consentedMember();
    await t.payInFull(m);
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
    expect(
      (
        await t.call(
          "PUT",
          `/v1/memberships/${mine.body.membership.membershipId}/coach`,
          { coachUserId: coachId },
          { token: lead.token },
        )
      ).status,
    ).toBe(404);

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
    const m = await t.consentedMember();
    const notYet = await t.call(
      "POST",
      "/v1/me/onboarding",
      { version: ONBOARDING_GUIDE.version },
      { token: m.token },
    );
    expect(notYet.body.code).toBe("MEMBERSHIP_NOT_ACTIVE");

    await t.payInFull(m);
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
