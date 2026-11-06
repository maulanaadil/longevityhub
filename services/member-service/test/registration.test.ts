import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { asc, eq } from "drizzle-orm";
import { auditLog } from "../src/db/schema";
import { profiles } from "../src/modules/registration/schema";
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
  const res = await t.registerReady(m.token, { hubId });
  expect(res.status).toBe(201);
  return { ...m, profileId: res.body.profileId as string };
};

const verify = (
  token: string,
  profileId: string,
  review: Record<string, unknown> = t.verifyReview(),
) =>
  t.call("POST", `/v1/registrations/${profileId}/verify`, review, {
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
      "registration.document_uploaded",
      "registration.document_uploaded",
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

  it("searches by name, Member ID or phone and counts every status", async () => {
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const budi = await t.member();
    const budiProfile = (
      await t.registerReady(budi.token, { fullName: "Budi Santoso" })
    ).body.profileId as string;
    await t.db
      .update(profiles)
      .set({ phone: "+6281299887766" })
      .where(eq(profiles.id, budiProfile));
    const siti = await registered();
    const verified = await verify(admin.token, siti.profileId);
    await registered(t.hubB);

    const list = async (query: string) =>
      (
        await t.call("GET", `/v1/registrations?${query}`, undefined, {
          token: admin.token,
        })
      ).body;
    const names = (body: { items: { fullName: string }[] }) =>
      body.items.map((i) => i.fullName);

    expect(names(await list("q=budi"))).toEqual(["Budi Santoso"]);
    expect(names(await list("q=0812-9988"))).toEqual(["Budi Santoso"]);
    expect((await list("q=0812-9988")).items[0].phone).toBe("+6281299887766");
    expect(
      names(await list(`q=${encodeURIComponent(verified.body.memberNumber)}`)),
    ).toEqual(["Siti Rahmawati"]);
    expect(names(await list("q=100%25"))).toEqual([]);

    const all = await list("sort=NAMA");
    expect(names(all)).toEqual(["Budi Santoso", "Siti Rahmawati"]);
    expect(all.counts).toEqual({
      SEMUA: 2,
      MENUNGGU_VERIFIKASI: 1,
      TERVERIFIKASI: 1,
      DITOLAK: 0,
    });
    expect((await list("status=DITOLAK&q=budi")).counts).toMatchObject({
      SEMUA: 1,
      MENUNGGU_VERIFIKASI: 1,
    });
    expect((await list(`hubId=${t.hubB}`)).items).toEqual([]);
    expect((await list("from=2000-01-01&to=2000-12-31")).counts.SEMUA).toBe(0);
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

describe("registration documents", () => {
  it("needs the KTP and the motivation video before Admin Hub can verify", async () => {
    const m = await t.member();
    const reg = await t.register(m.token);
    const profileId = reg.body.profileId as string;
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);

    expect((await verify(admin.token, profileId)).body.code).toBe(
      "DOCUMENTS_REQUIRED",
    );
    const ktp = await t.uploadDocument(m.token, "KTP");
    expect(ktp.status).toBe(200);
    expect(ktp.body).toMatchObject({
      documentsComplete: false,
      documents: [{ type: "KTP", fileName: "ktp.jpg", downloadUrl: null }],
    });
    const queue = await t.call("GET", "/v1/registrations", undefined, {
      token: admin.token,
    });
    expect(queue.body.items[0].documentsComplete).toBe(false);

    const video = await t.uploadDocument(m.token, "VIDEO_MOTIVASI");
    expect(video.body.documentsComplete).toBe(true);
    const detail = await t.call(
      "GET",
      `/v1/registrations/${profileId}`,
      undefined,
      { token: admin.token },
    );
    expect(
      detail.body.documents.map((d: { downloadUrl: string }) => d.downloadUrl),
    ).toEqual([
      expect.stringMatching(/^memory:\/\/download\//),
      expect.stringMatching(/^memory:\/\/download\//),
    ]);

    expect((await verify(admin.token, profileId)).status).toBe(200);
    expect((await t.uploadDocument(m.token, "KTP")).status).toBe(409);
  });

  it("needs the video review and the KTP identity, and one NIK per member", async () => {
    const first = await registered();
    const second = await registered();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);

    const missing = await verify(admin.token, first.profileId, {});
    expect(missing.status).toBe(400);
    const unchecked = await verify(
      admin.token,
      first.profileId,
      t.verifyReview({ identityMatches: false }),
    );
    expect(unchecked.status).toBe(400);
    const badNik = await verify(
      admin.token,
      first.profileId,
      t.verifyReview({ nik: "12345" }),
    );
    expect(badNik.status).toBe(400);

    const review = t.verifyReview();
    const ok = await verify(admin.token, first.profileId, review);
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({
      nik: review.nik,
      motivationNote: review.motivationNote,
    });
    const duplicate = await verify(admin.token, second.profileId, {
      ...t.verifyReview(),
      nik: review.nik,
    });
    expect(duplicate.body.code).toBe("NIK_ALREADY_REGISTERED");
  });

  it("lets only one of two simultaneous verifications claim a NIK", async () => {
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const a = await registered();
    const b = await registered();
    const review = t.verifyReview();

    const results = await Promise.all([
      verify(admin.token, a.profileId, review),
      verify(admin.token, b.profileId, review),
    ]);

    expect(results.map((r) => r.status).toSorted()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409)?.body.code).toBe(
      "NIK_ALREADY_REGISTERED",
    );
  });

  it("re-applies after a rejection with an optional health document", async () => {
    const m = await registered();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const early = await t.call(
      "POST",
      "/v1/me/registration/reapply",
      undefined,
      {
        token: m.token,
      },
    );
    expect(early.body.code).toBe("INVALID_STATUS_TRANSITION");
    await t.call(
      "POST",
      `/v1/registrations/${m.profileId}/reject`,
      { reason: "Foto KTP tidak terbaca" },
      { token: admin.token },
    );

    const ktp = await t.uploadDocument(m.token, "KTP");
    expect(ktp.body.code).toBe("INVALID_STATUS_TRANSITION");
    const letter = await t.uploadDocument(m.token, "DOKUMEN_KESEHATAN");
    expect(letter.status).toBe(200);
    expect(
      letter.body.documents.map((d: { type: string }) => d.type),
    ).toContain("DOKUMEN_KESEHATAN");

    const res = await t.call("POST", "/v1/me/registration/reapply", undefined, {
      token: m.token,
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("MENUNGGU_VERIFIKASI");
    expect(res.body.reappliedAt).not.toBeNull();
    const queue = await t.call(
      "GET",
      "/v1/registrations?status=MENUNGGU_VERIFIKASI",
      undefined,
      { token: admin.token },
    );
    expect(queue.body.items[0]).toMatchObject({
      profileId: m.profileId,
      documentsComplete: true,
    });
    expect(queue.body.items[0].reappliedAt).not.toBeNull();
    expect((await verify(admin.token, m.profileId)).status).toBe(200);
  });

  it("shows the full NIK only to Admin Hub", async () => {
    const m = await registered();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const doctor = await t.staff("DOKTER", [t.hubA]);
    const review = t.verifyReview();
    const verified = await verify(admin.token, m.profileId, review);
    const masked = `${review.nik.slice(0, 4)}********${review.nik.slice(-4)}`;

    const staffView = await t.call(
      "GET",
      `/v1/registrations/${m.profileId}`,
      undefined,
      { token: admin.token },
    );
    expect(staffView.body.nik).toBe(review.nik);
    const own = await t.call("GET", "/v1/me/registration", undefined, {
      token: m.token,
    });
    expect(own.body.nik).toBe(masked);
    const screening = await t.call(
      "GET",
      `/v1/screenings/${verified.body.screening.screeningId}`,
      undefined,
      { token: doctor.token },
    );
    expect(screening.body.profile.nik).toBe(masked);
  });

  it("keeps the latest upload per type and confirms only stored files", async () => {
    const m = await t.member();
    await t.register(m.token);
    await t.uploadDocument(m.token, "KTP");
    const again = await t.uploadDocument(m.token, "KTP");
    expect(again.body.documents).toHaveLength(1);

    const target = await t.call(
      "POST",
      "/v1/me/registration/documents/upload-url",
      {
        type: "VIDEO_MOTIVASI",
        fileName: "motivasi.mov",
        contentType: "video/quicktime",
        sizeBytes: 1000,
      },
      { token: m.token },
    );
    const confirm = await t.call(
      "POST",
      `/v1/me/registration/documents/${target.body.documentId}/confirm`,
      undefined,
      { token: m.token },
    );
    expect(confirm.body.code).toBe("DOCUMENT_NOT_UPLOADED");

    const wrongType = await t.call(
      "POST",
      "/v1/me/registration/documents/upload-url",
      {
        type: "KTP",
        fileName: "ktp.mp4",
        contentType: "video/mp4",
        sizeBytes: 1000,
      },
      { token: m.token },
    );
    expect(wrongType.status).toBe(400);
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
    anamnesis: {
      complaintsGoals: "Ingin menurunkan tekanan darah",
      relevantHistory: "Hipertensi sejak 2020",
      medicationsAllergies: "Amlodipin 5 mg; alergi udang",
    },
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
      anamnesis: kuning.anamnesis,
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

  it("doctor types the Lampiran 1 anamnesis; riwayat and obat may stay blank", async () => {
    const m = await verifiedMember();
    await submitHealthInfo(m.token);
    const doctor = await t.staff("DOKTER", [t.hubA]);

    const noComplaint = await decide(doctor.token, m.screeningId, {
      ...kuning,
      anamnesis: { ...kuning.anamnesis, complaintsGoals: "" },
    });
    expect(noComplaint.status).toBe(400);

    const res = await decide(doctor.token, m.screeningId, {
      ...kuning,
      anamnesis: {
        complaintsGoals: "Ingin lebih bugar",
        relevantHistory: "",
        medicationsAllergies: "",
      },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: "SELESAI",
      healthInfo: { medicalHistory: "Hipertensi sejak 2020" },
      anamnesis: {
        complaintsGoals: "Ingin lebih bugar",
        relevantHistory: "",
        medicationsAllergies: "",
      },
    });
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
        anamnesis: null,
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
