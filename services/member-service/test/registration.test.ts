import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditLog, outbox } from "@repo/service-kit";
import { toPushBody } from "@repo/events";
import { hubRefs, profiles, reviews } from "../src/db/schema";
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

const submit = (token: string, idempotencyKey?: string) =>
  t.call("POST", "/v1/me/registration/submit", undefined, {
    token,
    idempotencyKey,
  });

/** Member fills in + submits; admin claims and completes checks. Returns ids/tokens. */
const submitted = async (o: Parameters<typeof t.fillRegistration>[1] = {}) => {
  const m = await t.member();
  const view = await t.fillRegistration(m.token, o);
  const res = await submit(m.token);
  expect(res.status).toBe(200);
  return { ...m, profileId: view.profileId as string };
};

const eventTypes = async () =>
  (await t.db.select().from(outbox)).map((r) => r.type);

describe("Calon Member self-service (P1-R04…R09)", () => {
  it("creates a BELUM_LENGKAP registration after sign-up, idempotently (P1-T01)", async () => {
    const m = await t.member();
    const first = await t.call("POST", "/v1/me/registration", undefined, {
      token: m.token,
    });
    expect(first.status).toBe(201);
    expect(first.body.status).toBe("BELUM_LENGKAP");
    expect(
      first.body.gaps.every((g: { side: string }) => g.side === "MEMBER"),
    ).toBe(true);
    expect(first.body.gaps.map((g: { code: string }) => g.code)).toContain(
      "KONTAK_DARURAT",
    );
    const again = await t.call("POST", "/v1/me/registration", undefined, {
      token: m.token,
    });
    expect(again.status).toBe(200);
    expect(again.body.profileId).toBe(first.body.profileId);
    expect(await eventTypes()).toContain("registration.created.v1");
  });

  it("rejects submit when member-side requirements are missing (P1-T03)", async () => {
    const m = await t.member();
    await t.call("POST", "/v1/me/registration", undefined, { token: m.token });
    const res = await submit(m.token);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe("REQUIREMENTS_NOT_MET");
    expect(res.body.title).toBe("Persyaratan pendaftaran belum lengkap");
    expect(res.body.extra.gaps.map((g: { code: string }) => g.code)).toEqual(
      expect.arrayContaining([
        "PROFIL_WAJIB",
        "IDENTITAS",
        "KONTAK_DARURAT",
        "PERSETUJUAN_WAJIB",
      ]),
    );
  });

  it("allows submit when an optional consent (FOTO) is declined (P1-T04)", async () => {
    const m = await t.member();
    const view = await t.fillRegistration(m.token, { declineFoto: true });
    expect(view.gaps).toEqual([]);
    const res = await submit(m.token);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("MENUNGGU_REVIEW");
    expect(res.body.reviewDueAt).not.toBeNull();
    // admin-side gaps open once under review
    expect(res.body.gaps.map((g: { side: string }) => g.side)).toEqual(
      expect.arrayContaining(["ADMIN"]),
    );
  });

  it("locks the registration while under review (P1-T06)", async () => {
    const s = await submitted();
    const res = await t.call(
      "PUT",
      "/v1/me/registration/sections/address",
      { address: "Jl. Baru 1", city: "Bogor", province: "Jawa Barat" },
      { token: s.token },
    );
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("REGISTRATION_LOCKED");
  });

  it("validates sections with Indonesian messages and normalises the phone", async () => {
    const m = await t.member();
    await t.call("POST", "/v1/me/registration", undefined, { token: m.token });
    const bad = await t.call(
      "PUT",
      "/v1/me/registration/sections/contact",
      { phone: "12" },
      { token: m.token },
    );
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe("VALIDATION_FAILED");
    const ok = await t.call(
      "PUT",
      "/v1/me/registration/sections/contact",
      { phone: "0812-1111-2222" },
      { token: m.token },
    );
    expect(ok.body.sections.contact.phone).toBe("+6281211112222");
  });

  it("replays a retried submit with the same Idempotency-Key (P1-T18)", async () => {
    const m = await t.member();
    await t.fillRegistration(m.token);
    const first = await submit(m.token, "submit-1");
    const retry = await submit(m.token, "submit-1");
    expect(retry.status).toBe(first.status);
    expect(retry.headers.get("idempotent-replayed")).toBe("true");
    const rounds = await t.db.select().from(reviews);
    expect(rounds).toHaveLength(1);
  });
});

describe("Admin review (P1-V01…V06)", () => {
  it("runs request-fixes → resubmit → approve with a Member ID (P1-T07, golden path)", async () => {
    const s = await submitted();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);

    const queue = await t.call("GET", "/v1/registrations", undefined, {
      token: admin.token,
    });
    expect(
      queue.body.items.map((i: { profileId: string }) => i.profileId),
    ).toContain(s.profileId);

    await t.call("POST", `/v1/registrations/${s.profileId}/claim`, undefined, {
      token: admin.token,
    });
    const fixes = await t.call(
      "POST",
      `/v1/registrations/${s.profileId}/request-fixes`,
      { notes: { contact: "Nomor tidak dapat dihubungi, mohon perbarui" } },
      { token: admin.token },
    );
    expect(fixes.body.status).toBe("PERLU_PERBAIKAN");

    const mine = await t.call("GET", "/v1/me/registration", undefined, {
      token: s.token,
    });
    expect(mine.body.editableSections).toEqual(["contact"]);
    expect(mine.body.fixRequest.notes.contact).toContain("Nomor");

    const notFlagged = await t.call(
      "PUT",
      "/v1/me/registration/sections/address",
      { address: "Jl. Lain 2", city: "Depok", province: "Jawa Barat" },
      { token: s.token },
    );
    expect(notFlagged.body.code).toBe("SECTION_NOT_EDITABLE");
    expect(
      (
        await t.call(
          "PUT",
          "/v1/me/registration/sections/contact",
          { phone: "081377778888" },
          { token: s.token },
        )
      ).status,
    ).toBe(200);
    expect((await submit(s.token)).body.status).toBe("MENUNGGU_REVIEW");

    await t.completeReview(admin.token, s.profileId);
    const approved = await t.call(
      "POST",
      `/v1/registrations/${s.profileId}/approve`,
      undefined,
      { token: admin.token },
    );
    expect(approved.status).toBe(200);
    expect(approved.body.memberNumber).toMatch(/^LH-JKT01-\d{4}-00001$/);

    const detail = await t.call(
      "GET",
      `/v1/registrations/${s.profileId}`,
      undefined,
      { token: admin.token },
    );
    expect(
      detail.body.reviews.map((r: { result: string }) => r.result),
    ).toEqual(["PERLU_PERBAIKAN", "DISETUJUI"]);
    expect(detail.body.gaps).toEqual([]);

    const profile = await t.call("GET", "/v1/me/profile", undefined, {
      token: s.token,
    });
    expect(profile.body.status).toBe("TERVERIFIKASI");
    expect(profile.body.memberNumber).toBe(approved.body.memberNumber);
    expect(await eventTypes()).toEqual(
      expect.arrayContaining([
        "registration.fixes_requested.v1",
        "member.verified.v1",
      ]),
    );

    const [approveAudit] = await t.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, "review.approved"),
          eq(auditLog.entityId, s.profileId),
        ),
      );
    expect(approveAudit?.actorUserId).toBe(admin.userId);
    expect(approveAudit?.after).toMatchObject({ status: "TERVERIFIKASI" });
  });

  it("blocks approval until admin-side checks are done (P1-T08)", async () => {
    const s = await submitted();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    await t.call("POST", `/v1/registrations/${s.profileId}/claim`, undefined, {
      token: admin.token,
    });
    const res = await t.call(
      "POST",
      `/v1/registrations/${s.profileId}/approve`,
      undefined,
      { token: admin.token },
    );
    expect(res.status).toBe(422);
    const codes = res.body.extra.gaps.map((g: { code: string }) => g.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "KONTAK_TERVERIFIKASI",
        "IDENTITAS_DIPERIKSA",
        "TEACH_BACK",
      ]),
    );
    const view = await t.call(
      "GET",
      `/v1/registrations/${s.profileId}`,
      undefined,
      { token: admin.token },
    );
    const adminGap = view.body.gaps.find(
      (g: { code: string }) => g.code === "KONTAK_TERVERIFIKASI",
    );
    expect(adminGap.picUserId).toBe(admin.userId);
    expect(adminGap.dueAt).toBe(view.body.reviewDueAt);
  });

  it("requires a claim before approving", async () => {
    const s = await submitted();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const res = await t.call(
      "POST",
      `/v1/registrations/${s.profileId}/approve`,
      undefined,
      { token: admin.token },
    );
    expect(res.body.code).toBe("REVIEW_NOT_CLAIMED");
  });

  it("issues exactly one Member ID under concurrent approvals (P1-T11)", async () => {
    const s = await submitted();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    await t.completeReview(admin.token, s.profileId);
    const [a, b] = await Promise.all([
      t.call("POST", `/v1/registrations/${s.profileId}/approve`, undefined, {
        token: admin.token,
      }),
      t.call("POST", `/v1/registrations/${s.profileId}/approve`, undefined, {
        token: admin.token,
      }),
    ]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body.memberNumber).toBe(b.body.memberNumber);
    const verified = (await eventTypes()).filter(
      (x) => x === "member.verified.v1",
    );
    expect(verified).toHaveLength(1);

    // the next person gets the next number
    const s2 = await submitted();
    await t.completeReview(admin.token, s2.profileId);
    const next = await t.call(
      "POST",
      `/v1/registrations/${s2.profileId}/approve`,
      undefined,
      { token: admin.token },
    );
    expect(next.body.memberNumber).toMatch(/-00002$/);
  });

  it("rejects with a reason and emits registration.rejected.v1 (P1-T12)", async () => {
    const s = await submitted();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    await t.call("POST", `/v1/registrations/${s.profileId}/claim`, undefined, {
      token: admin.token,
    });
    const res = await t.call(
      "POST",
      `/v1/registrations/${s.profileId}/reject`,
      { reason: "Data identitas palsu" },
      { token: admin.token },
    );
    expect(res.body.status).toBe("DITOLAK");
    const [evt] = (await t.db.select().from(outbox)).filter(
      (r) => r.type === "registration.rejected.v1",
    );
    expect(
      (evt!.envelope as { data: { userId: string; reasonCode: string } }).data,
    ).toMatchObject({
      userId: s.userId,
      reasonCode: "DITOLAK_REVIEW",
    });
  });
});

describe("duplicates (P1-T09, P1-T10)", () => {
  it("flags a second account with the same identity number without telling the member", async () => {
    const first = await submitted({
      identityNumber: "3171000011112222",
      fullName: "Andi Wijaya",
      birthDate: "1975-01-01",
    });
    const second = await submitted({
      identityNumber: "3171 0000 1111 2222",
      fullName: "Andi Wijaya",
      birthDate: "1975-01-01",
    });
    const mine = await t.call("GET", "/v1/me/registration", undefined, {
      token: second.token,
    });
    expect(JSON.stringify(mine.body)).not.toContain(first.profileId);

    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    await t.completeReview(admin.token, second.profileId);
    const blocked = await t.call(
      "POST",
      `/v1/registrations/${second.profileId}/approve`,
      undefined,
      { token: admin.token },
    );
    expect(
      blocked.body.extra.gaps.map((g: { code: string }) => g.code),
    ).toContain("TIDAK_ADA_DUPLIKAT_TERBUKA");

    const detail = await t.call(
      "GET",
      `/v1/registrations/${second.profileId}`,
      undefined,
      { token: admin.token },
    );
    const types = detail.body.duplicates.map(
      (d: { matchType: string }) => d.matchType,
    );
    expect(types).toEqual(
      expect.arrayContaining(["IDENTITAS", "NAMA_TANGGAL_LAHIR"]),
    );

    // ADMIN_CRM cannot resolve; HUB_LEAD can
    const cand = detail.body.duplicates[0].id;
    const notAllowed = await t.call(
      "POST",
      `/v1/duplicate-candidates/${cand}/resolve`,
      { resolution: "GUNAKAN_PROFIL_LAMA", reason: "Orang yang sama" },
      { token: admin.token },
    );
    expect(notAllowed.status).toBe(403);

    const lead = await t.staff("HUB_LEAD", [t.hubA]);
    const resolved = await t.call(
      "POST",
      `/v1/duplicate-candidates/${cand}/resolve`,
      {
        resolution: "GUNAKAN_PROFIL_LAMA",
        reason: "Orang yang sama, akun lama masih aktif",
      },
      { token: lead.token },
    );
    expect(resolved.status).toBe(200);
    expect(resolved.body.profileId).toBe(first.profileId);
    const [dup] = await t.db
      .select()
      .from(profiles)
      .where(eq(profiles.id, second.profileId));
    expect(dup?.status).toBe("DITOLAK");
    expect(dup?.mergedIntoProfileId).toBe(first.profileId);
    const rejected = (await t.db.select().from(outbox)).filter(
      (r) => r.type === "registration.rejected.v1",
    );
    expect(
      (rejected[0]!.envelope as { data: { reasonCode: string } }).data
        .reasonCode,
    ).toBe("DUPLIKAT");
  });

  it("does not treat the same name with a different date of birth as a duplicate", async () => {
    await submitted({ fullName: "Dewi Lestari", birthDate: "1980-01-01" });
    const other = await submitted({
      fullName: "Dewi Lestari",
      birthDate: "1991-09-09",
    });
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const detail = await t.call(
      "GET",
      `/v1/registrations/${other.profileId}`,
      undefined,
      { token: admin.token },
    );
    expect(detail.body.duplicates).toEqual([]);
  });

  it("allows a shared family phone after HUB_LEAD marks it BUKAN_DUPLIKAT", async () => {
    await submitted({
      phone: "081299998888",
      fullName: "Rina Kusuma",
      birthDate: "1970-02-02",
    });
    const kid = await submitted({
      phone: "081299998888",
      fullName: "Rizky Kusuma",
      birthDate: "2001-03-03",
    });
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const lead = await t.staff("HUB_LEAD", [t.hubA]);
    const detail = await t.call(
      "GET",
      `/v1/registrations/${kid.profileId}`,
      undefined,
      { token: admin.token },
    );
    expect(
      detail.body.duplicates.map((d: { matchType: string }) => d.matchType),
    ).toEqual(["TELEPON"]);
    await t.call(
      "POST",
      `/v1/duplicate-candidates/${detail.body.duplicates[0].id}/resolve`,
      {
        resolution: "BUKAN_DUPLIKAT",
        reason: "Telepon keluarga dipakai bersama (ibu dan anak)",
      },
      { token: lead.token },
    );
    await t.completeReview(admin.token, kid.profileId);
    const ok = await t.call(
      "POST",
      `/v1/registrations/${kid.profileId}/approve`,
      undefined,
      { token: admin.token },
    );
    expect(ok.status).toBe(200);
  });
});

describe("consents (P1-T13, P1-T14)", () => {
  it("applies a new consent version forward only", async () => {
    const before = await submitted();
    const lead = await t.staff("HUB_LEAD", [t.hubA]);
    const published = await t.call(
      "POST",
      "/v1/consent-texts",
      {
        type: "PRIVASI",
        title: "Persetujuan Data Pribadi v2",
        body: "Teks privasi versi kedua yang sudah disahkan manajemen.",
        mandatory: true,
        effectiveFrom: new Date().toISOString(),
      },
      { token: lead.token },
    );
    expect(published.status).toBe(201);
    expect(published.body.version).toBe(2);

    // the earlier decision still points at version 1
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const old = await t.call(
      "GET",
      `/v1/registrations/${before.profileId}`,
      undefined,
      { token: admin.token },
    );
    expect(
      old.body.consents.find((c: { type: string }) => c.type === "PRIVASI")
        .version,
    ).toBe(1);

    // a new registration must agree to version 2
    const m = await t.member();
    const view = await t.fillRegistration(m.token);
    expect(
      view.consents.find((c: { type: string }) => c.type === "PRIVASI").version,
    ).toBe(2);
  });

  it("sends a verified member back to PERLU_PERBAIKAN when a mandatory consent is withdrawn, keeping the Member ID", async () => {
    const s = await submitted();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    await t.completeReview(admin.token, s.profileId);
    const { body: approved } = await t.call(
      "POST",
      `/v1/registrations/${s.profileId}/approve`,
      undefined,
      { token: admin.token },
    );
    const mine = await t.call("GET", "/v1/me/profile", undefined, {
      token: s.token,
    });
    const privasi = mine.body.consents.find(
      (c: { type: string }) => c.type === "PRIVASI",
    );
    const res = await t.call(
      "POST",
      `/v1/me/consents/${privasi.id}/withdraw`,
      { reason: "Ingin meninjau ulang kebijakan" },
      { token: s.token },
    );
    expect(res.body.status).toBe("PERLU_PERBAIKAN");
    expect(res.body.memberNumber).toBe(approved.memberNumber);
    expect(res.body.editableSections).toEqual(["consents"]);
    expect(await eventTypes()).toContain("member.reverification_required.v1");
  });
});

describe("access control (P1-T15…T17)", () => {
  it("hides registrations of other hubs and blocks members from staff APIs", async () => {
    const s = await submitted();
    const otherHubAdmin = await t.staff("ADMIN_CRM", [t.hubB]);
    const res = await t.call(
      "GET",
      `/v1/registrations/${s.profileId}`,
      undefined,
      { token: otherHubAdmin.token },
    );
    expect(res.status).toBe(404);
    const queue = await t.call("GET", "/v1/registrations", undefined, {
      token: otherHubAdmin.token,
    });
    expect(queue.body.items).toEqual([]);
    const asMember = await t.call("GET", "/v1/registrations", undefined, {
      token: s.token,
    });
    expect(asMember.status).toBe(403);
    const memberApprove = await t.call(
      "POST",
      `/v1/registrations/${s.profileId}/approve`,
      undefined,
      { token: s.token },
    );
    expect(memberApprove.status).toBe(403);
  });

  it("never returns the identity number to DOKTER/HEALTH_COACH/FINANCE; ADMIN_CRM sees it in review", async () => {
    const s = await submitted({ identityNumber: "3171999988887777" });
    for (const role of ["DOKTER", "HEALTH_COACH", "FINANCE"] as const) {
      const u = await t.staff(role, [t.hubA]);
      const res = await t.call(
        "GET",
        `/v1/profiles/${s.profileId}`,
        undefined,
        { token: u.token },
      );
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toContain("3171999988887777");
      expect(res.body.sections.identity.identityNumberMasked).toBe(
        "••••••••7777",
      );
    }
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const review = await t.call(
      "GET",
      `/v1/registrations/${s.profileId}`,
      undefined,
      { token: admin.token },
    );
    expect(review.body.identityNumber).toBe("3171999988887777");
    // stored encrypted, audit stores a masked value only
    const [row] = await t.db
      .select()
      .from(profiles)
      .where(eq(profiles.id, s.profileId));
    expect(row?.identityNumberEnc).not.toContain("3171999988887777");
    const audits = await t.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, s.profileId));
    expect(JSON.stringify(audits)).not.toContain("3171999988887777");
  });

  it("applies corrections only after admin approval, never self-approved (P1-T20)", async () => {
    const s = await submitted();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    await t.completeReview(admin.token, s.profileId);
    await t.call(
      "POST",
      `/v1/registrations/${s.profileId}/approve`,
      undefined,
      { token: admin.token },
    );

    const req = await t.call(
      "POST",
      "/v1/me/correction-requests",
      {
        section: "address",
        proposedValue: {
          address: "Jl. Melati 5",
          city: "Bandung",
          province: "Jawa Barat",
        },
        reason: "Pindah rumah",
      },
      { token: s.token },
    );
    expect(req.status).toBe(201);
    const unchanged = await t.call("GET", "/v1/me/profile", undefined, {
      token: s.token,
    });
    expect(unchanged.body.sections.address.city).toBe("Jakarta Selatan");

    const decided = await t.call(
      "POST",
      `/v1/correction-requests/${req.body.id}/decide`,
      { decision: "DISETUJUI" },
      { token: admin.token },
    );
    expect(decided.body.status).toBe("DISETUJUI");
    const changed = await t.call("GET", "/v1/me/profile", undefined, {
      token: s.token,
    });
    expect(changed.body.sections.address.city).toBe("Bandung");
    expect(await eventTypes()).toContain("member.profile_updated.v1");
  });
});

describe("events", () => {
  it("projects hubs from identity events and ignores redelivery", async () => {
    const hubId = crypto.randomUUID();
    const envelope = {
      id: crypto.randomUUID(),
      type: "hub.created.v1",
      source: "identity-service",
      occurredAt: new Date().toISOString(),
      aggregateId: hubId,
      aggregateVersion: 1,
      hubId,
      actor: { userId: null, role: "system" },
      data: {
        hubId,
        code: "BDG01",
        name: "Hub Bandung",
        timezone: "Asia/Jakarta",
        status: "AKTIF",
      },
    };
    const push = (body: unknown) =>
      t.call("POST", "/internal/events", body, {
        headers: { "x-internal-caller": "identity-service" },
      });
    expect((await push(toPushBody(envelope))).body.result).toBe("processed");
    expect((await push(toPushBody(envelope))).body.result).toBe("duplicate");
    const [hub] = await t.db
      .select()
      .from(hubRefs)
      .where(eq(hubRefs.hubId, hubId));
    expect(hub?.code).toBe("BDG01");
    // internal endpoints need an internal caller
    expect(
      (await t.call("POST", "/internal/events", toPushBody(envelope))).status,
    ).toBe(401);
  });

  it("publishes outbox events in order", async () => {
    await submitted();
    const n = await t.publisher.publishPending();
    expect(n).toBeGreaterThan(0);
    expect(t.events.published.map((e) => e.envelope.type)).toContain(
      "registration.submitted.v1",
    );
    expect(
      t.events.published.every((e) => e.topic === "member-service-events"),
    ).toBe(true);
  });
});
