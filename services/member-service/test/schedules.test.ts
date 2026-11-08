import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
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

const create = (token: string, body: Record<string, unknown>) =>
  t.call("POST", "/v1/schedules", body, { token });

describe("scheduling (SOP Registrasi langkah 11)", () => {
  it("lists members without a baseline and flags them after 3 business days", async () => {
    const fresh = await t.activeMember();
    const late = await t.activeMember({ activatedDaysAgo: 10 });
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const pending = await t.call(
      "GET",
      "/v1/schedules/pending-baseline",
      undefined,
      {
        token: admin.token,
      },
    );
    const byProfile = Object.fromEntries(
      pending.body.items.map((i: { profileId: string }) => [i.profileId, i]),
    );
    expect(byProfile[late.profileId].overdue).toBe(true);
    expect(byProfile[fresh.profileId].overdue).toBe(false);
    expect(byProfile[fresh.profileId].hubTimezone).toBe("Asia/Jakarta");
    expect(pending.body.items[0].profileId).toBe(late.profileId);

    const denpasar = await t.activeMember({ hubId: t.hubB });
    const lead = await t.staff("HUB_LEAD", [t.hubB]);
    const wita = await t.call(
      "GET",
      "/v1/schedules/pending-baseline",
      undefined,
      { token: lead.token },
    );
    expect(
      wita.body.items.find(
        (i: { profileId: string }) => i.profileId === denpasar.profileId,
      )?.hubTimezone,
    ).toBe("Asia/Makassar");
    const witaVisit = await create(lead.token, {
      profileId: denpasar.profileId,
      type: "BASELINE",
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      location: "Hub Denpasar",
    });
    expect(witaVisit.body.hubTimezone).toBe("Asia/Makassar");
    const listed = await t.call("GET", "/v1/schedules", undefined, {
      token: lead.token,
    });
    expect(listed.body.items[0].hubTimezone).toBe("Asia/Makassar");
    const profile = await t.call(
      "GET",
      `/v1/registrations/${denpasar.profileId}`,
      undefined,
      { token: lead.token },
    );
    expect(profile.body.hubTimezone).toBe("Asia/Makassar");

    await create(admin.token, {
      profileId: late.profileId,
      type: "BASELINE",
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      location: "Hub Jakarta",
    });
    const after = await t.call(
      "GET",
      "/v1/schedules/pending-baseline",
      undefined,
      {
        token: admin.token,
      },
    );
    expect(
      after.body.items.map((i: { profileId: string }) => i.profileId),
    ).toEqual([fresh.profileId]);
  });

  it("lets a Health Coach schedule as themselves and Admin Hub assign a coach", async () => {
    const m = await t.activeMember();
    const coach = await t.staff("HEALTH_COACH", [t.hubA]);
    t.staffNames.set(coach.userId, "Health Coach JKT01");
    t.coaches.push({
      userId: coach.userId,
      name: "Health Coach JKT01",
      email: "c@x",
      hubId: t.hubA,
    });

    const startsAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const own = await create(coach.token, {
      profileId: m.profileId,
      type: "BASELINE",
      startsAt,
      location: "Hub Jakarta",
    });
    expect(own.status).toBe(201);
    expect(own.body).toMatchObject({
      type: "BASELINE",
      durationMinutes: 60,
      status: "TERJADWAL",
      officer: { userId: coach.userId, name: "Health Coach JKT01" },
    });

    const lead = await t.staff("HUB_LEAD", [t.hubA]);
    const week6 = await create(lead.token, {
      profileId: m.profileId,
      type: "MONITORING_MINGGU_6",
      startsAt: new Date(Date.now() + 42 * 86_400_000).toISOString(),
      location: "Online",
      officerUserId: coach.userId,
    });
    expect(week6.body.officer.name).toBe("Health Coach JKT01");
    expect(
      (
        await create(lead.token, {
          profileId: m.profileId,
          type: "KONSULTASI",
          startsAt,
          location: "Online",
          officerUserId: randomUUID(),
        })
      ).body.code,
    ).toBe("OFFICER_NOT_FOUND");

    const mine = await t.call("GET", "/v1/me/schedules", undefined, {
      token: m.token,
    });
    expect(mine.body.items.map((s: { type: string }) => s.type)).toEqual([
      "BASELINE",
      "MONITORING_MINGGU_6",
    ]);
    expect(mine.body.timezone).toBe("Asia/Jakarta");
  });

  it("reschedules, completes and then freezes a schedule", async () => {
    const m = await t.activeMember();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const s = await create(admin.token, {
      profileId: m.profileId,
      type: "BASELINE",
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      location: "Hub Jakarta",
    });
    const moved = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const patched = await t.call(
      "PATCH",
      `/v1/schedules/${s.body.scheduleId}`,
      { startsAt: moved, location: "Ruang 2" },
      { token: admin.token },
    );
    expect(patched.body).toMatchObject({
      startsAt: moved,
      location: "Ruang 2",
    });
    const done = await t.call(
      "PATCH",
      `/v1/schedules/${s.body.scheduleId}`,
      { status: "SELESAI" },
      { token: admin.token },
    );
    expect(done.body.status).toBe("SELESAI");
    expect(
      (
        await t.call(
          "PATCH",
          `/v1/schedules/${s.body.scheduleId}`,
          { status: "DIBATALKAN" },
          { token: admin.token },
        )
      ).status,
    ).toBe(409);
  });

  it("lists the schedules that start inside a calendar range", async () => {
    const m = await t.activeMember();
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const day = 86_400_000;
    const at = (days: number) =>
      new Date(Date.now() + days * day).toISOString();
    await create(admin.token, {
      profileId: m.profileId,
      type: "BASELINE",
      startsAt: at(1),
      location: "Hub Jakarta",
    });
    await create(admin.token, {
      profileId: m.profileId,
      type: "KONSULTASI",
      startsAt: at(10),
      location: "Hub Jakarta",
    });
    const range = new URLSearchParams({ from: at(0), to: at(5) });
    const listed = await t.call("GET", `/v1/schedules?${range}`, undefined, {
      token: admin.token,
    });
    expect(listed.body.items.map((s: { type: string }) => s.type)).toEqual([
      "BASELINE",
    ]);
  });

  it("schedules the screening visit at the hub before any membership", async () => {
    const m = await t.member();
    const reg = await t.registerReady(m.token);
    const profileId = reg.body.profileId as string;
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const doctor = await t.staff("DOKTER", [t.hubA]);
    t.coaches.push({
      userId: doctor.userId,
      name: "dr. Rina",
      email: "d@x",
      hubId: t.hubA,
      role: "DOKTER",
    });
    const visit = {
      profileId,
      type: "SKRINING",
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      location: "Hub Jakarta",
      officerUserId: doctor.userId,
    };
    expect((await create(admin.token, visit)).status).toBe(409);

    await t.call(
      "POST",
      `/v1/registrations/${profileId}/verify`,
      t.verifyReview(),
      { token: admin.token },
    );
    const { officerUserId: _, ...noDoctor } = visit;
    expect((await create(admin.token, noDoctor)).status).toBe(400);
    const coach = await t.staff("HEALTH_COACH", [t.hubA]);
    t.coaches.push({
      userId: coach.userId,
      name: "Health Coach JKT01",
      email: "c@x",
      hubId: t.hubA,
    });
    expect(
      (await create(admin.token, { ...visit, officerUserId: coach.userId }))
        .body.code,
    ).toBe("OFFICER_NOT_FOUND");
    const doctors = await t.call(
      "GET",
      `/v1/doctors?hubId=${t.hubA}`,
      undefined,
      { token: admin.token },
    );
    expect(doctors.body.items.map((d: { name: string }) => d.name)).toEqual([
      "dr. Rina",
    ]);

    const res = await create(admin.token, visit);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      type: "SKRINING",
      status: "TERJADWAL",
      officer: { userId: doctor.userId, name: "dr. Rina" },
      motivationNote: t.verifyReview().motivationNote,
    });
    const listed = await t.call("GET", "/v1/schedules", undefined, {
      token: coach.token,
    });
    expect(listed.body.items[0].motivationNote).toBe(
      t.verifyReview().motivationNote,
    );
    const mine = await t.call("GET", "/v1/me/schedules", undefined, {
      token: m.token,
    });
    expect(mine.body.items.map((s: { type: string }) => s.type)).toEqual([
      "SKRINING",
    ]);
    expect(mine.body.items[0].motivationNote).toBeNull();
    expect(
      (await create(admin.token, { ...visit, type: "BASELINE" })).body.code,
    ).toBe("MEMBERSHIP_NOT_ACTIVE");
  });

  it("needs an active membership and stays inside the hub", async () => {
    const m = await t.member();
    const reg = await t.register(m.token);
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const res = await create(admin.token, {
      profileId: reg.body.profileId,
      type: "BASELINE",
      startsAt: new Date().toISOString(),
      location: "Hub",
    });
    expect(res.body.code).toBe("MEMBERSHIP_NOT_ACTIVE");

    const other = await t.activeMember({ hubId: t.hubB });
    const coachA = await t.staff("HEALTH_COACH", [t.hubA]);
    expect(
      (
        await create(coachA.token, {
          profileId: other.profileId,
          type: "BASELINE",
          startsAt: new Date().toISOString(),
          location: "Hub",
        })
      ).status,
    ).toBe(404);
    const doctor = await t.staff("DOKTER", [t.hubA]);
    expect(
      (await t.call("GET", "/v1/schedules", undefined, { token: doctor.token }))
        .status,
    ).toBe(403);
  });
});
