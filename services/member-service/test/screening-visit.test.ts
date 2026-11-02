import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { asc, sql } from "drizzle-orm";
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

const addDoctor = async (name = "dr. Rina") => {
  const doctor = await t.staff("DOKTER", [t.hubA]);
  t.coaches.push({
    userId: doctor.userId,
    name,
    email: `${doctor.userId}@x`,
    hubId: t.hubA,
    role: "DOKTER",
  });
  return doctor;
};

const verifiedMember = async (fullName?: string) => {
  const m = await t.member();
  const reg = await t.registerReady(m.token, fullName ? { fullName } : {});
  const admin = await t.staff("ADMIN_CRM", [t.hubA]);
  await t.call(
    "POST",
    `/v1/registrations/${reg.body.profileId}/verify`,
    t.verifyReview(),
    { token: admin.token },
  );
  return { ...m, admin, profileId: reg.body.profileId as string };
};

const options = (token: string, query = "") =>
  t.call("GET", `/v1/me/screening/visit-options${query}`, undefined, {
    token,
  });
const book = (token: string, body: Record<string, unknown>) =>
  t.call("PUT", "/v1/me/screening/visit", body, { token });

const nextSaturday = () => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7 || 7));
  return d.toISOString().slice(0, 10);
};

describe("member books the skrining visit (SOP Skrining §5 langkah 1)", () => {
  it("books with the Hub's only doctor, then moves the visit and keeps the doctor", async () => {
    const doctor = await addDoctor();
    const m = await verifiedMember();

    const opts = await options(m.token);
    expect(opts.status).toBe(200);
    expect(opts.body).toMatchObject({
      doctors: [{ userId: doctor.userId, name: "dr. Rina" }],
      doctorUserId: doctor.userId,
      location: "Hub Jakarta",
      timezone: "Asia/Jakarta",
      current: null,
    });
    const [first, second] = opts.body.days as {
      date: string;
      times: string[];
    }[];
    expect(first!.times[0]).toBe("08:00");
    expect(first!.times.at(-1)).toBe("16:00");
    for (const d of opts.body.days as { date: string }[])
      expect([0, 6]).not.toContain(new Date(`${d.date}T00:00:00Z`).getUTCDay());

    const booked = await book(m.token, { date: first!.date, time: "09:00" });
    expect(booked.status).toBe(200);
    expect(booked.body).toMatchObject({
      type: "SKRINING",
      status: "TERJADWAL",
      location: "Hub Jakarta",
      officer: { userId: doctor.userId, name: "dr. Rina" },
      motivationNote: null,
    });

    const moved = await book(m.token, { date: second!.date, time: "13:30" });
    expect(moved.status).toBe(200);
    expect(moved.body.scheduleId).toBe(booked.body.scheduleId);
    expect(moved.body.officer.userId).toBe(doctor.userId);
    expect(moved.body.startsAt).not.toBe(booked.body.startsAt);
    const queue = await t.call(
      "GET",
      "/v1/screenings?status=MENUNGGU_SKRINING",
      undefined,
      { token: doctor.token },
    );
    expect(queue.body.items[0].visit).toEqual({
      startsAt: moved.body.startsAt,
      officer: { userId: doctor.userId, name: "dr. Rina" },
    });
    expect(await auditActions()).toEqual(
      expect.arrayContaining([
        "schedule.booked_by_member",
        "schedule.rescheduled_by_member",
      ]),
    );
  });

  it("lets the member move a visit Admin Hub booked, and stops a second visit", async () => {
    const doctor = await addDoctor();
    const m = await verifiedMember();
    const day = (await options(m.token)).body.days[0].date as string;
    const byAdmin = await t.call(
      "POST",
      "/v1/schedules",
      {
        profileId: m.profileId,
        type: "SKRINING",
        startsAt: new Date(`${day}T02:00:00Z`).toISOString(),
        location: "Ruang dokter",
        officerUserId: doctor.userId,
      },
      { token: m.admin.token },
    );
    expect(byAdmin.status).toBe(201);
    expect(
      (
        await t.call(
          "POST",
          "/v1/schedules",
          {
            profileId: m.profileId,
            type: "SKRINING",
            startsAt: new Date(`${day}T05:00:00Z`).toISOString(),
            location: "Ruang dokter",
            officerUserId: doctor.userId,
          },
          { token: m.admin.token },
        )
      ).body.code,
    ).toBe("SCREENING_VISIT_EXISTS");

    const opts = await options(m.token);
    expect(opts.body.current.scheduleId).toBe(byAdmin.body.scheduleId);
    const moved = await book(m.token, { date: day, time: "14:00" });
    expect(moved.body).toMatchObject({
      scheduleId: byAdmin.body.scheduleId,
      location: "Ruang dokter",
      officer: { userId: doctor.userId },
    });
  });

  it("keeps a doctor to one member per time slot", async () => {
    await addDoctor();
    const a = await verifiedMember();
    const b = await verifiedMember();
    const day = (await options(a.token)).body.days[0].date as string;
    expect((await book(a.token, { date: day, time: "10:00" })).status).toBe(
      200,
    );

    const free = (await options(b.token)).body.days.find(
      (d: { date: string }) => d.date === day,
    ).times as string[];
    expect(free).not.toContain("10:00");
    expect(free).not.toContain("09:30");
    expect(free).toContain("11:00");
    expect((await book(b.token, { date: day, time: "10:30" })).body.code).toBe(
      "SLOT_UNAVAILABLE",
    );
  });

  it("asks which doctor when the Hub has several, and rejects days and hours outside the Hub's", async () => {
    const first = await addDoctor("dr. Rina");
    await addDoctor("dr. Budi");
    const m = await verifiedMember();
    const opts = await options(m.token);
    expect(opts.body.doctorUserId).toBeNull();
    expect(
      (await options(m.token, `?doctorUserId=${first.userId}`)).body
        .doctorUserId,
    ).toBe(first.userId);
    const day = opts.body.days[0].date as string;

    expect((await book(m.token, { date: day, time: "09:00" })).status).toBe(
      400,
    );
    expect(
      (
        await book(m.token, {
          date: nextSaturday(),
          time: "09:00",
          doctorUserId: first.userId,
        })
      ).status,
    ).toBe(400);
    for (const time of ["07:30", "16:30", "09:15"])
      expect(
        (await book(m.token, { date: day, time, doctorUserId: first.userId }))
          .status,
      ).toBe(400);
    expect(
      (
        await book(m.token, {
          date: day,
          time: "09:00",
          doctorUserId: first.userId,
        })
      ).body.officer.name,
    ).toBe("dr. Rina");
  });

  it("moves a visit half an hour without clashing with itself, but not onto another member's hour", async () => {
    await addDoctor();
    const a = await verifiedMember();
    const b = await verifiedMember();
    const day = (await options(a.token)).body.days[0].date as string;
    await book(a.token, { date: day, time: "09:00" });
    const own = (await options(a.token)).body.days.find(
      (d: { date: string }) => d.date === day,
    ).times as string[];
    expect(own).toEqual(expect.arrayContaining(["08:30", "09:00", "09:30"]));
    expect((await book(a.token, { date: day, time: "09:30" })).status).toBe(
      200,
    );

    const moved = await book(b.token, { date: day, time: "13:00" });
    expect((await book(b.token, { date: day, time: "10:00" })).body.code).toBe(
      "SLOT_UNAVAILABLE",
    );
    const byAdmin = await t.call(
      "PATCH",
      `/v1/schedules/${moved.body.scheduleId}`,
      { startsAt: new Date(`${day}T03:00:00Z`).toISOString() },
      { token: a.admin.token },
    );
    expect(byAdmin.body.code).toBe("SLOT_UNAVAILABLE");
  });

  it("is closed before verification", async () => {
    await addDoctor();
    const m = await t.member();
    await t.registerReady(m.token);
    expect((await options(m.token)).status).toBe(409);
  });

  it("lets the doctor search the queue and filter it by visit and deadline", async () => {
    const doctor = await addDoctor();
    const today = await verifiedMember("Budi Hartono");
    const later = await verifiedMember("Sari Wulandari");
    const none = await verifiedMember("Joko 100%_Sehat");
    const day = (await options(later.token)).body.days[0].date as string;
    const visitToday = await book(today.token, { date: day, time: "09:00" });
    await book(later.token, { date: day, time: "11:00" });
    await t.db.execute(
      sql`update jadwal_member set mulai = now() where id = ${visitToday.body.scheduleId}`,
    );
    await t.db.execute(
      sql`update skrining_awal set tenggat = now() - interval '1 day' where profil_id = ${none.profileId}`,
    );
    const names = async (query: string) =>
      (
        await t.call("GET", `/v1/screenings?${query}`, undefined, {
          token: doctor.token,
        })
      ).body.items.map((i: { fullName: string }) => i.fullName);

    expect(await names("filter=HARI_INI")).toEqual(["Budi Hartono"]);
    expect(await names("filter=BELUM_DIJADWALKAN")).toEqual([
      "Joko 100%_Sehat",
    ]);
    expect(await names("filter=LEWAT_TENGGAT")).toEqual(["Joko 100%_Sehat"]);
    expect(await names("q=wulan")).toEqual(["Sari Wulandari"]);
    expect(await names("q=100%25_")).toEqual(["Joko 100%_Sehat"]);
    expect(await names("q=%25")).toEqual(["Joko 100%_Sehat"]);
    const all = (
      await t.call("GET", "/v1/screenings", undefined, { token: doctor.token })
    ).body.items as { fullName: string; memberNumber: string }[];
    const budi = all.find((i) => i.fullName === "Budi Hartono")!;
    expect(
      await names(`q=${budi.memberNumber.slice(-5).toLowerCase()}`),
    ).toEqual(["Budi Hartono"]);
    expect(await names("sort=TERBARU")).toEqual([
      "Joko 100%_Sehat",
      "Sari Wulandari",
      "Budi Hartono",
    ]);
    expect(await names("sort=TERLAMA")).toEqual([
      "Budi Hartono",
      "Sari Wulandari",
      "Joko 100%_Sehat",
    ]);
    expect(await names("status=SELESAI&healthStatus=HIJAU")).toEqual([]);
  });
});
