import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { asc } from "drizzle-orm";
import { auditLog } from "../src/db/schema";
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

const auditActions = async () =>
  (await t.db.select().from(auditLog).orderBy(asc(auditLog.occurredAt))).map(
    (a) => a.action,
  );

const registered = async (hubId = t.hubA) => {
  const m = await t.member();
  const res = await t.register(m.token, { hubId });
  expect(res.status).toBe(201);
  return { ...m, profileId: res.body.profileId as string };
};

const verify = (token: string, profileId: string) =>
  t.call("POST", `/v1/registrations/${profileId}/verify`, undefined, {
    token,
  });

describe("onboarding", () => {
  it("creates a Calon Member waiting for verification, once per account", async () => {
    const m = await t.member();
    const first = await t.register(m.token);
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({
      status: "MENUNGGU_VERIFIKASI",
      fullName: "Siti Rahmawati",
      hubName: "Hub Jakarta",
      memberNumber: null,
      screening: null,
    });
    expect((await t.register(m.token)).status).toBe(409);
    const mine = await t.call("GET", "/v1/me/registration", undefined, {
      token: m.token,
    });
    expect(mine.body.profileId).toBe(first.body.profileId);
    expect(await auditActions()).toEqual(["registration.created"]);
  });

  it("returns 404 before the onboarding data is sent", async () => {
    const m = await t.member();
    const res = await t.call("GET", "/v1/me/registration", undefined, {
      token: m.token,
    });
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("REGISTRATION_NOT_FOUND");
  });

  it("validates input with Indonesian messages and rejects unknown hubs", async () => {
    const m = await t.member();
    const bad = await t.register(m.token, { birthDate: "12-04-1975" });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe("VALIDATION_FAILED");
    const unknownHub = await t.register(m.token, {
      hubId: crypto.randomUUID(),
    });
    expect(unknownHub.status).toBe(404);
    expect(unknownHub.body.code).toBe("HUB_NOT_FOUND");
  });
});

describe("verification by admin hub", () => {
  it("issues the Member ID and opens the first screening due in 2 business days", async () => {
    const m = await registered();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const queue = await t.call("GET", "/v1/registrations", undefined, {
      token: admin.token,
    });
    expect(
      queue.body.items.map((i: { profileId: string }) => i.profileId),
    ).toEqual([m.profileId]);

    const res = await verify(admin.token, m.profileId);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("TERVERIFIKASI");
    expect(res.body.memberNumber).toMatch(/^LH-JKT01-\d{4}-00001$/);
    expect(res.body.screening).toMatchObject({
      status: "MENUNGGU_SKRINING",
      healthInfo: null,
      healthStatus: null,
      overdue: false,
    });
    const dueInDays =
      (Date.parse(res.body.screening.dueAt) - Date.now()) / 86_400_000;
    expect(dueInDays).toBeGreaterThan(1);
    expect(dueInDays).toBeLessThan(5);
    expect(await auditActions()).toEqual([
      "registration.created",
      "registration.verified",
    ]);

    const mine = await t.call("GET", "/v1/me/registration", undefined, {
      token: m.token,
    });
    expect(mine.body.memberNumber).toBe(res.body.memberNumber);
    expect(mine.body.screening.status).toBe("MENUNGGU_SKRINING");
  });

  it("issues exactly one Member ID and one screening under concurrent verifies", async () => {
    const m = await registered();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const [a, b] = await Promise.all([
      verify(admin.token, m.profileId),
      verify(admin.token, m.profileId),
    ]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body.memberNumber).toBe(b.body.memberNumber);
    expect(a.body.screening.screeningId).toBe(b.body.screening.screeningId);
    const actions = await auditActions();
    expect(actions.filter((x) => x === "registration.verified")).toHaveLength(
      1,
    );

    const next = await registered();
    expect(
      (await verify(admin.token, next.profileId)).body.memberNumber,
    ).toMatch(/-00002$/);
  });

  it("lists every status when no filter is given, newest first", async () => {
    const waiting = await registered();
    const verified = await registered();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    await verify(admin.token, verified.profileId);
    const all = await t.call("GET", "/v1/registrations", undefined, {
      token: admin.token,
    });
    expect(
      all.body.items.map((i: { profileId: string; status: string }) => [
        i.profileId,
        i.status,
      ]),
    ).toEqual([
      [verified.profileId, "TERVERIFIKASI"],
      [waiting.profileId, "MENUNGGU_VERIFIKASI"],
    ]);
    const onlyWaiting = await t.call(
      "GET",
      "/v1/registrations?status=MENUNGGU_VERIFIKASI",
      undefined,
      { token: admin.token },
    );
    expect(onlyWaiting.body.items).toHaveLength(1);
  });

  it("rejects with a reason and keeps the decision in the audit log", async () => {
    const m = await registered();
    const lead = await t.staff("HUB_LEAD", [t.hubA]);
    const res = await t.call(
      "POST",
      `/v1/registrations/${m.profileId}/reject`,
      { reason: "Data identitas tidak sesuai" },
      { token: lead.token },
    );
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: "DITOLAK",
      rejectionReason: "Data identitas tidak sesuai",
      screening: null,
    });
    expect((await verify(lead.token, m.profileId)).status).toBe(409);
    expect(await auditActions()).toContain("registration.rejected");
  });
});

describe("first screening (SOP Skrining)", () => {
  const verifiedMember = async () => {
    const m = await registered();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const v = await verify(admin.token, m.profileId);
    return { ...m, screeningId: v.body.screening.screeningId as string };
  };
  const healthInfo = {
    complaintsGoals: "Ingin menurunkan berat badan dan tekanan darah",
    medicalHistory: "Hipertensi sejak 2020",
    medicationsAllergies: "Amlodipin 5 mg; alergi udang",
    activityLimitations: "Nyeri lutut saat naik tangga",
    redFlags: [],
  };
  const kuning = {
    examination: "TD 150/95 mmHg, BMI 29",
    clinicalAssessment: "Hipertensi grade 1 terkontrol obat",
    healthStatus: "KUNING",
    directive: "LANJUT_DENGAN_MONITORING",
    directiveNotes:
      "Pantau tekanan darah tiap minggu; hindari latihan intensitas tinggi",
    location: "Hub Jakarta",
  };
  const submitHealthInfo = (token: string, body: unknown = healthInfo) =>
    t.call("PUT", "/v1/me/screening/health-info", body, { token });
  const decide = (token: string, screeningId: string, body: unknown = kuning) =>
    t.call("POST", `/v1/screenings/${screeningId}/decision`, body, { token });

  it("member submits health info, then the doctor records Kuning once", async () => {
    const m = await verifiedMember();
    const doctor = await t.staff("DOKTER", [t.hubA]);

    expect((await decide(doctor.token, m.screeningId)).body.code).toBe(
      "HEALTH_INFO_REQUIRED",
    );
    const info = await submitHealthInfo(m.token);
    expect(info.status).toBe(200);
    expect(info.body.healthInfo).toMatchObject({
      medicalHistory: "Hipertensi sejak 2020",
      redFlags: [],
    });

    const queue = await t.call("GET", "/v1/screenings", undefined, {
      token: doctor.token,
    });
    expect(queue.body.items[0]).toMatchObject({
      screeningId: m.screeningId,
      fullName: "Siti Rahmawati",
      healthInfoSubmitted: true,
      healthStatus: null,
    });

    const res = await decide(doctor.token, m.screeningId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: "SELESAI",
      healthStatus: "KUNING",
      directive: "LANJUT_DENGAN_MONITORING",
      eligibility: "LAYAK_BERSYARAT",
      doctorId: doctor.userId,
      profile: { profileId: m.profileId },
    });
    expect((await decide(doctor.token, m.screeningId)).status).toBe(409);
    expect((await submitHealthInfo(m.token)).status).toBe(409);
    expect(await auditActions()).toEqual(
      expect.arrayContaining([
        "screening.health_info_submitted",
        "screening.decided",
      ]),
    );

    const mine = await t.call("GET", "/v1/me/registration", undefined, {
      token: m.token,
    });
    expect(mine.body.screening.eligibility).toBe("LAYAK_BERSYARAT");
  });

  it("validates the result form: arahan must match the status, Merah needs notes", async () => {
    const m = await verifiedMember();
    await submitHealthInfo(m.token, {
      ...healthInfo,
      redFlags: ["NYERI_DADA"],
    });
    const doctor = await t.staff("DOKTER", [t.hubA]);
    const mismatch = await decide(doctor.token, m.screeningId, {
      ...kuning,
      healthStatus: "HIJAU",
      directive: "RUJUK",
    });
    expect(mismatch.status).toBe(400);
    const noNotes = await decide(doctor.token, m.screeningId, {
      ...kuning,
      healthStatus: "MERAH",
      directive: "RUJUK",
      directiveNotes: "",
    });
    expect(noNotes.status).toBe(400);
    const merah = await decide(doctor.token, m.screeningId, {
      ...kuning,
      healthStatus: "MERAH",
      directive: "RUJUK",
      directiveNotes: "Rujuk ke IGD untuk evaluasi nyeri dada",
    });
    expect(merah.body.eligibility).toBe("DIRUJUK");
  });

  it("only doctors see and decide screenings; Admin Hub (CRM and Hub Lead) cannot", async () => {
    const m = await verifiedMember();
    await submitHealthInfo(m.token);
    for (const role of ["HUB_LEAD", "ADMIN_CRM"] as const) {
      const admin = await t.staff(role, [t.hubA]);
      expect(
        (
          await t.call("GET", `/v1/screenings/${m.screeningId}`, undefined, {
            token: admin.token,
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await t.call("GET", "/v1/screenings", undefined, {
            token: admin.token,
          })
        ).status,
      ).toBe(403);
      expect((await decide(admin.token, m.screeningId)).status).toBe(403);
    }
  });

  it("shows Admin Hub (CRM and Hub Lead) the screening status but never the clinical notes", async () => {
    const m = await verifiedMember();
    await submitHealthInfo(m.token);
    const doctor = await t.staff("DOKTER", [t.hubA]);
    await decide(doctor.token, m.screeningId);
    for (const role of ["ADMIN_CRM", "HUB_LEAD"] as const) {
      const admin = await t.staff(role, [t.hubA]);
      const view = await t.call(
        "GET",
        `/v1/registrations/${m.profileId}`,
        undefined,
        {
          token: admin.token,
        },
      );
      expect(view.body.screening).toMatchObject({
        healthInfoSubmitted: true,
        healthInfo: null,
        examination: null,
        clinicalAssessment: null,
        directiveNotes: null,
        healthStatus: "KUNING",
        eligibility: "LAYAK_BERSYARAT",
      });
    }
  });

  it("has no screening to fill before verification", async () => {
    const m = await registered();
    expect((await submitHealthInfo(m.token)).body.code).toBe(
      "SCREENING_NOT_FOUND",
    );
  });
});

describe("access control", () => {
  it("hides members and screenings of other hubs and blocks members from staff APIs", async () => {
    const m = await registered(t.hubB);
    const adminA = await t.staff("ADMIN_CRM", [t.hubA]);
    const adminB = await t.staff("ADMIN_CRM", [t.hubB]);
    const queueA = await t.call("GET", "/v1/registrations", undefined, {
      token: adminA.token,
    });
    expect(queueA.body.items).toEqual([]);
    expect(
      (
        await t.call("GET", `/v1/registrations/${m.profileId}`, undefined, {
          token: adminA.token,
        })
      ).status,
    ).toBe(404);
    expect((await verify(adminA.token, m.profileId)).status).toBe(404);

    const v = await verify(adminB.token, m.profileId);
    const doctorA = await t.staff("DOKTER", [t.hubA]);
    expect(
      (
        await t.call(
          "GET",
          `/v1/screenings/${v.body.screening.screeningId}`,
          undefined,
          {
            token: doctorA.token,
          },
        )
      ).status,
    ).toBe(404);

    expect(
      (await t.call("GET", "/v1/registrations", undefined, { token: m.token }))
        .status,
    ).toBe(403);
  });

  it("lets SUPER_ADMIN_IT verify in any hub", async () => {
    const m = await registered(t.hubB);
    const owner = await t.staff("SUPER_ADMIN_IT", []);
    const res = await verify(owner.token, m.profileId);
    expect(res.status).toBe(200);
    expect(res.body.memberNumber).toMatch(/^LH-DPS01-/);
  });

  it("forbids verifying your own registration", async () => {
    const m = await registered();
    const self = await t.staff("ADMIN_CRM", [t.hubA], m.userId);
    const res = await verify(self.token, m.profileId);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("SELF_APPROVAL_FORBIDDEN");
  });
});
