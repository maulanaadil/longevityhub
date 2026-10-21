import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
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

/** A verified member with an active membership, inserted directly (activation is covered elsewhere). */
const activeMember = async (
  opts: { activatedDaysAgo?: number; hubId?: string } = {},
) => {
  const m = await t.member();
  const reg = await t.register(m.token, { hubId: opts.hubId ?? t.hubA });
  const profileId = reg.body.profileId as string;
  const hubId = opts.hubId ?? t.hubA;
  await t.db.execute(
    sql`update profil_member set status = 'TERVERIFIKASI' where id = ${profileId}`,
  );
  const pkg = randomUUID();
  await t.db
    .execute(sql`insert into paket (id, kode, nama, durasi, manfaat, termasuk, tidak_termasuk)
    values (${pkg}, ${`P-${pkg.slice(0, 6)}`}, 'Program 12 Minggu', '12 minggu', '{}', '{}', '{}')`);
  const inv = randomUUID();
  await t.db
    .execute(sql`insert into tagihan (id, nomor_tagihan, profil_id, hub_id, paket_id, kode_paket, nama_paket, periode, harga, diskon_persen, total, status, instruksi_pembayaran)
    values (${inv}, ${`INV-${inv.slice(0, 8)}`}, ${profileId}, ${hubId}, ${pkg}, 'P', 'Program 12 Minggu', 'BULANAN', 1, 0, 1, 'LUNAS', '{}'::jsonb)`);
  const activated = new Date(
    Date.now() - (opts.activatedDaysAgo ?? 0) * 86_400_000,
  );
  await t.db
    .execute(sql`insert into periode_membership (id, profil_id, hub_id, tagihan_id, paket_id, nama_paket, periode, mulai, berakhir, dibuat_pada)
    values (${randomUUID()}, ${profileId}, ${hubId}, ${inv}, ${pkg}, 'Program 12 Minggu', 'BULANAN', current_date, current_date + 30, ${activated})`);
  return { ...m, profileId };
};

const create = (token: string, body: Record<string, unknown>) =>
  t.call("POST", "/v1/schedules", body, { token });

describe("scheduling (SOP Registrasi langkah 11)", () => {
  it("lists members without a baseline and flags them after 3 business days", async () => {
    const fresh = await activeMember();
    const late = await activeMember({ activatedDaysAgo: 10 });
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
    expect(pending.body.items[0].profileId).toBe(late.profileId);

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
    const m = await activeMember();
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
  });

  it("reschedules, completes and then freezes a schedule", async () => {
    const m = await activeMember();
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
    const m = await activeMember();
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
    const visit = {
      profileId,
      type: "SKRINING",
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      location: "Hub Jakarta",
    };
    expect((await create(admin.token, visit)).status).toBe(409);

    await t.call(
      "POST",
      `/v1/registrations/${profileId}/verify`,
      t.verifyReview(),
      { token: admin.token },
    );
    const res = await create(admin.token, visit);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      type: "SKRINING",
      status: "TERJADWAL",
      motivationNote: t.verifyReview().motivationNote,
    });
    const coach = await t.staff("HEALTH_COACH", [t.hubA]);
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

    const other = await activeMember({ hubId: t.hubB });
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
