import { eq, sql } from "drizzle-orm";
import { decodeJwt } from "jose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MEAL_FOODS_MAX, MEAL_WATER_MAX_LITRES } from "@repo/contracts";
import {
  AppError,
  atLocalTime,
  localDate,
  nextLocalDate,
} from "@repo/service-kit";
import { communityEvents } from "../src/modules/community/schema";
import { invoices } from "../src/modules/invoices/schema";
import { programs } from "../src/modules/program/schema";
import { profiles } from "../src/modules/registration/schema";
import { hubWeek } from "../src/modules/community/service";
import { programWeek } from "../src/modules/coaching/service";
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

const JAKARTA = "Asia/Jakarta";
const EXERCISES = [
  "Jalan kaki",
  "Dorong tembok",
  "Duduk berdiri",
  "Naik turun tangga",
  "Plank",
  "Squat",
];
const portion = { amount: 15, unit: "sendok / 1x makan" };
const content = (exercises = 3) => ({
  exercises: EXERCISES.slice(0, exercises).map((name) => ({
    name,
    amount: 10,
    unit: "kali / 30 detik",
    frequency: "Setiap hari",
  })),
  mealPattern: { portions: { PAGI: portion, SIANG: portion, MALAM: portion } },
  nutrition: [
    {
      name: "Tablet Energi",
      timing: "Setelah sarapan",
      amount: 1,
      unit: "kali",
    },
  ],
});

const hubStaff = async (
  role: "DOKTER" | "ADMIN_CRM" | "HEALTH_COACH",
  name: string,
  hubId = t.hubA,
) => {
  const s = await t.staff(role, [hubId]);
  t.staffNames.set(s.userId, name);
  t.coaches.push({
    userId: s.userId,
    name,
    email: `${s.userId}@x`,
    hubId,
    role,
  });
  return s;
};

const inbox = async (token: string) => ({
  items: await t.notices(decodeJwt(token).sub ?? ""),
});

const myProgram = async (token: string) =>
  (await t.call("GET", "/v1/me/program", undefined, { token })).body;

const submit = (token: string, programId: string, body: unknown) =>
  t.call("POST", `/v1/programs/${programId}/versions`, body, { token });

const decide = (token: string, body: unknown) =>
  t.call("POST", "/v1/me/program/decision", body, { token });

const approvedMember = async (doctor: { token: string }) => {
  const m = await t.consentedMember();
  const { programId } = await myProgram(m.token);
  await submit(doctor.token, programId, content());
  await decide(m.token, { decision: "DISETUJUI" });
  return { ...m, programId: programId as string };
};

const runningMember = async (
  doctor: { token: string },
  coach: { userId: string },
) => {
  const m = await approvedMember(doctor);
  await t.call(
    "PUT",
    "/v1/me/program/coach",
    { coachUserId: coach.userId },
    { token: m.token },
  );
  await t.payInFull(m);
  const startDate = localDate(new Date(), JAKARTA);
  const res = await t.call(
    "POST",
    `/v1/programs/${m.programId}/implementation`,
    { startDate },
    { token: m.admin.token },
  );
  expect(res.status).toBe(200);
  return { ...m, startDate };
};

/** Identity fails only the Admin Hub lookup, so coach lookups still work. */
const withAdminLookupDown = async <T>(run: () => Promise<T>) => {
  const identity = t.deps.identity;
  const client = identity.client;
  identity.client = async <R>(url: string): Promise<R> => {
    const u = new URL(url);
    if (
      u.pathname === "/internal/staff" &&
      u.searchParams.get("role") === "ADMIN_CRM"
    )
      throw new AppError("UPSTREAM_UNAVAILABLE");
    return client<R>(url);
  };
  try {
    return await run();
  } finally {
    identity.client = client;
  }
};

const inDays = (days: number, time: string) =>
  atLocalTime(
    localDate(new Date(Date.now() + days * 86_400_000), JAKARTA),
    time,
    JAKARTA,
  ).toISOString();

describe("program week helpers", () => {
  it("counts program weeks from the start date", () => {
    expect(programWeek("2026-11-04", "2026-11-04")).toBe(1);
    expect(programWeek("2026-11-04", "2026-11-10")).toBe(1);
    expect(programWeek("2026-11-04", "2026-11-11")).toBe(2);
  });

  it("starts the community week on Monday in hub time", () => {
    const sundayNight = new Date("2026-11-08T16:30:00Z");
    expect(hubWeek(sundayNight, "Asia/Jakarta").start.toISOString()).toBe(
      "2026-11-01T17:00:00.000Z",
    );
    expect(hubWeek(sundayNight, "Asia/Makassar").start.toISOString()).toBe(
      "2026-11-08T16:00:00.000Z",
    );
  });
});

describe("Order program (after Ketentuan & Persetujuan)", () => {
  it("opens the order once every agreement is accepted and tells the hub's doctors", async () => {
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    await hubStaff("DOKTER", "dr. Bali", t.hubB);

    const m = await t.consentedMember();
    const mine = await t.call("GET", "/v1/me/registration", undefined, {
      token: m.token,
    });
    expect(mine.body.program).toMatchObject({
      status: "MENUNGGU_PROGRAM",
      versions: [],
      coach: null,
    });

    const notes = await inbox(doctor.token);
    expect(notes.items).toEqual([
      expect.objectContaining({
        userIds: [doctor.userId],
        hubId: t.hubA,
        type: "ORDER_PROGRAM",
        title: "Order program baru",
        target: { kind: "PROGRAM", id: mine.body.program.programId },
      }),
    ]);
    expect(notes.items[0]?.body).not.toContain("Siti");

    const queue = await t.call("GET", "/v1/programs", undefined, {
      token: doctor.token,
    });
    expect(queue.body.items).toEqual([
      expect.objectContaining({
        profileId: m.profileId,
        status: "MENUNGGU_PROGRAM",
        healthStatus: "HIJAU",
        membershipActive: false,
      }),
    ]);
    const otherHub = await t.staff("DOKTER", [t.hubB]);
    expect(
      (
        await t.call("GET", "/v1/programs", undefined, {
          token: otherHub.token,
        })
      ).body.items,
    ).toEqual([]);
  });

  it("takes 3 to 5 exercises, then lets the member reject with a reason and approve the revision", async () => {
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const m = await t.consentedMember();
    const { programId } = await myProgram(m.token);

    for (const n of [2, 6]) {
      const bad = await submit(doctor.token, programId, content(n));
      expect(bad.body.code).toBe("VALIDATION_FAILED");
    }
    const notYet = await decide(m.token, { decision: "DISETUJUI" });
    expect(notYet.body.code).toBe("INVALID_STATUS_TRANSITION");

    const first = await submit(doctor.token, programId, content(3));
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({
      status: "MENUNGGU_PERSETUJUAN",
      versions: [{ version: 1, author: { name: "dr. Rina" }, decision: null }],
    });
    expect((await inbox(m.token)).items[0]?.type).toBe("PROGRAM_SIAP_DITINJAU");

    const review = await myProgram(m.token);
    expect(review.versions[0].content.exercises).toHaveLength(3);
    expect(review.versions[0].content.mealPattern.portions.PAGI).toEqual(
      portion,
    );

    for (const body of [
      { decision: "DITOLAK" },
      { decision: "DITOLAK", reason: "terlalu" },
    ]) {
      const bad = await decide(m.token, body);
      expect(bad.body.code).toBe("VALIDATION_FAILED");
    }
    const reason = "Lutut saya sakit kalau naik turun tangga";
    const rejected = await decide(m.token, { decision: "DITOLAK", reason });
    expect(rejected.body.program).toMatchObject({
      status: "PERLU_REVISI",
      versions: [{ decision: { decision: "DITOLAK", reason } }],
    });
    expect((await inbox(doctor.token)).items[0]?.type).toBe("PROGRAM_DITOLAK");
    const queue = await t.call("GET", "/v1/programs", undefined, {
      token: doctor.token,
    });
    expect(queue.body.items[0]).toMatchObject({
      status: "PERLU_REVISI",
      rejectionReason: reason,
    });

    const second = await submit(doctor.token, programId, content(5));
    expect(
      second.body.versions.map((v: { version: number }) => v.version),
    ).toEqual([2, 1]);
    const approved = await decide(m.token, { decision: "DISETUJUI" });
    expect(approved.body.program).toMatchObject({
      status: "PILIH_COACH",
      versions: [
        { version: 2, decision: { decision: "DISETUJUI" } },
        { version: 1 },
      ],
    });
    expect((await inbox(doctor.token)).items[0]?.type).toBe(
      "PROGRAM_DISETUJUI",
    );
    expect((await decide(m.token, { decision: "DISETUJUI" })).body.code).toBe(
      "INVALID_STATUS_TRANSITION",
    );
    expect((await submit(doctor.token, programId, content())).body.code).toBe(
      "INVALID_STATUS_TRANSITION",
    );

    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const seenByAdmin = await t.call(
      "GET",
      `/v1/programs/${programId}`,
      undefined,
      { token: admin.token },
    );
    expect(seenByAdmin.body.versions).toEqual([]);
    expect(seenByAdmin.body.history).toEqual([
      expect.objectContaining({ version: 2, decision: "DISETUJUI" }),
      expect.objectContaining({ version: 1, decision: "DITOLAK" }),
    ]);
    expect(JSON.stringify(seenByAdmin.body)).not.toContain(reason);
    expect(seenByAdmin.body.profile.screening.clinicalAssessment).toBeNull();
    const otherCoach = await t.staff("HEALTH_COACH", [t.hubA]);
    expect(
      (
        await t.call("GET", `/v1/programs/${programId}`, undefined, {
          token: otherCoach.token,
        })
      ).status,
    ).toBe(404);
  });

  it("lets the member choose a coach and tells Admin Hub once the membership is active", async () => {
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const coach = await hubStaff("HEALTH_COACH", "Coach Andi");
    const baliCoach = await hubStaff("HEALTH_COACH", "Coach Bali", t.hubB);
    const m = await approvedMember(doctor);
    t.coaches.push({
      userId: m.admin.userId,
      name: "Admin JKT",
      email: "a@x",
      hubId: t.hubA,
      role: "ADMIN_CRM",
    });

    const options = await t.call("GET", "/v1/me/program/coaches", undefined, {
      token: m.token,
    });
    expect(options.body.items).toEqual([
      { userId: coach.userId, name: "Coach Andi" },
    ]);
    const wrongHub = await t.call(
      "PUT",
      "/v1/me/program/coach",
      { coachUserId: baliCoach.userId },
      { token: m.token },
    );
    expect(wrongHub.body.code).toBe("COACH_NOT_FOUND");
    const chosen = await t.call(
      "PUT",
      "/v1/me/program/coach",
      { coachUserId: coach.userId },
      { token: m.token },
    );
    expect(chosen.body.program).toMatchObject({
      status: "MENUNGGU_JADWAL",
      coach: { userId: coach.userId, name: "Coach Andi" },
    });
    expect((await inbox(m.admin.token)).items).toEqual([]);

    await t.payInFull(m);
    const notes = await inbox(m.admin.token);
    expect(notes.items.map((n: { type: string }) => n.type)).toEqual([
      "PERLU_JADWAL_PELAKSANAAN",
    ]);
    const mine = await t.call("GET", "/v1/me/registration", undefined, {
      token: m.token,
    });
    expect(mine.body.membership.coach).toEqual({
      userId: coach.userId,
      name: "Coach Andi",
    });
    const queue = await t.call("GET", "/v1/programs", undefined, {
      token: m.admin.token,
    });
    expect(queue.body.items).toEqual([
      expect.objectContaining({
        programId: m.programId,
        membershipActive: true,
        healthStatus: null,
        rejectionReason: null,
      }),
    ]);
  });

  it("rolls the payment back when identity cannot name the Admin Hub to notify, so it can be retried", async () => {
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const coach = await hubStaff("HEALTH_COACH", "Coach Andi");
    const m = await approvedMember(doctor);
    t.coaches.push({
      userId: m.admin.userId,
      name: "Admin JKT",
      email: "a@x",
      hubId: t.hubA,
      role: "ADMIN_CRM",
    });
    await t.call(
      "PUT",
      "/v1/me/program/coach",
      { coachUserId: coach.userId },
      { token: m.token },
    );
    const down = await withAdminLookupDown(() => t.payInFull(m));

    expect(down.body.code).toBe("UPSTREAM_UNAVAILABLE");
    expect((await inbox(m.admin.token)).items).toEqual([]);
    const [invoice] = await t.db
      .select({ id: invoices.id, status: invoices.status })
      .from(invoices)
      .innerJoin(profiles, eq(profiles.id, invoices.profileId))
      .where(eq(profiles.id, m.profileId));
    expect(invoice?.status).toBe("MENUNGGU_VERIFIKASI");

    const retried = await t.call(
      "POST",
      `/v1/invoices/${invoice?.id}/verify`,
      undefined,
      { token: m.admin.token },
    );
    expect(retried.status).toBe(200);
    expect(
      (await inbox(m.admin.token)).items.map((n: { type: string }) => n.type),
    ).toEqual(["PERLU_JADWAL_PELAKSANAAN"]);
  });

  it("makes a payment wait for a coach choice in flight, so Admin Hub is told exactly once", async () => {
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const coach = await hubStaff("HEALTH_COACH", "Coach Andi");
    const m = await approvedMember(doctor);
    t.coaches.push({
      userId: m.admin.userId,
      name: "Admin JKT",
      email: "a@x",
      hubId: t.hubA,
      role: "ADMIN_CRM",
    });
    const invoiceId = await t.preparePayment(m);

    let locked!: () => void;
    let release!: () => void;
    const lockTaken = new Promise<void>((r) => (locked = r));
    const released = new Promise<void>((r) => (release = r));
    // Stands in for chooseCoach: it holds the program lock and saw no active membership, so it sends nothing.
    const coachChoice = t.db.transaction(async (tx) => {
      await tx
        .select()
        .from(programs)
        .where(eq(programs.id, m.programId))
        .for("update");
      locked();
      await released;
      await tx
        .update(programs)
        .set({
          status: "MENUNGGU_JADWAL",
          coachUserId: coach.userId,
          coachName: "Coach Andi",
        })
        .where(eq(programs.id, m.programId));
    });
    await lockTaken;

    let paid = false;
    const payment = t
      .call("POST", `/v1/invoices/${invoiceId}/verify`, undefined, {
        token: m.admin.token,
      })
      .finally(() => {
        paid = true;
      });
    await new Promise((r) => setTimeout(r, 300));
    expect(paid).toBe(false);

    release();
    await coachChoice;
    expect((await payment).status).toBe(200);
    expect(
      (await inbox(m.admin.token)).items.map((n: { type: string }) => n.type),
    ).toEqual(["PERLU_JADWAL_PELAKSANAAN"]);
  });

  it("lets the member choose a coach while identity is down unless Admin Hub must be told now", async () => {
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const coach = await hubStaff("HEALTH_COACH", "Coach Andi");
    const choose = (token: string) =>
      t.call(
        "PUT",
        "/v1/me/program/coach",
        { coachUserId: coach.userId },
        { token },
      );

    const unpaid = await approvedMember(doctor);
    expect((await withAdminLookupDown(() => choose(unpaid.token))).status).toBe(
      200,
    );

    const paid = await approvedMember(doctor);
    await t.payInFull(paid);
    const down = await withAdminLookupDown(() => choose(paid.token));
    expect(down.body.code).toBe("UPSTREAM_UNAVAILABLE");
    expect((await myProgram(paid.token)).status).toBe("PILIH_COACH");
    expect((await choose(paid.token)).status).toBe(200);
  });

  it("needs an active membership and a start date from today to schedule the implementation", async () => {
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const coach = await hubStaff("HEALTH_COACH", "Coach Andi");
    const m = await approvedMember(doctor);
    await t.call(
      "PUT",
      "/v1/me/program/coach",
      { coachUserId: coach.userId },
      { token: m.token },
    );
    const today = localDate(new Date(), JAKARTA);
    const unpaid = await t.call(
      "POST",
      `/v1/programs/${m.programId}/implementation`,
      { startDate: today },
      { token: m.admin.token },
    );
    expect(unpaid.body.code).toBe("MEMBERSHIP_NOT_ACTIVE");
    await t.payInFull(m);
    const past = await t.call(
      "POST",
      `/v1/programs/${m.programId}/implementation`,
      { startDate: "2020-01-06" },
      { token: m.admin.token },
    );
    expect(past.body.code).toBe("VALIDATION_FAILED");

    const scheduled = await t.call(
      "POST",
      `/v1/programs/${m.programId}/implementation`,
      { startDate: today },
      { token: m.admin.token },
    );
    expect(scheduled.body).toMatchObject({
      status: "BERJALAN",
      startDate: today,
      endDate: new Date(Date.parse(`${today}T00:00:00Z`) + 83 * 86_400_000)
        .toISOString()
        .slice(0, 10),
    });
    expect((await inbox(m.token)).items[0]?.type).toBe("PROGRAM_BERJALAN");
    expect((await inbox(coach.token)).items[0]?.type).toBe("PROGRAM_BERJALAN");
    const coachView = await t.call(
      "GET",
      `/v1/programs/${m.programId}`,
      undefined,
      { token: coach.token },
    );
    expect(coachView.body.versions).toHaveLength(1);
  });
});

describe("pola makan", () => {
  it("stores only the meals the doctor sets", async () => {
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const m = await t.consentedMember();
    const { programId } = await myProgram(m.token);
    const res = await submit(doctor.token, programId, {
      ...content(),
      mealPattern: { portions: { MALAM: { amount: 1, unit: "piring kecil" } } },
    });
    expect(res.status).toBe(201);
    expect(res.body.versions[0].content.mealPattern).toEqual({
      portions: { MALAM: { amount: 1, unit: "piring kecil" } },
    });
    const { mealPattern: _, ...noMeals } = content();
    await decide(m.token, {
      decision: "DITOLAK",
      reason: "Belum cocok dengan jadwal saya",
    });
    const second = await submit(doctor.token, programId, noMeals);
    expect(second.body.versions[0].content.mealPattern).toEqual({
      portions: {},
    });
  });

  it("round-trips the foods and the water of each meal time", async () => {
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const m = await t.consentedMember();
    const { programId } = await myProgram(m.token);
    const mealPattern = {
      portions: {
        PAGI: {
          foods: [
            { name: "Nasi merah", amount: 1, unit: "centong" },
            { name: "Sayur bening" },
          ],
          waterLitres: 0.5,
        },
        SIANG: { waterLitres: 1.5 },
        MALAM: { amount: 1, unit: "piring kecil" },
      },
      notes: "Perbanyak sayur",
    };
    const res = await submit(doctor.token, programId, {
      ...content(),
      mealPattern,
    });
    expect(res.status).toBe(201);
    expect(res.body.versions[0].content.mealPattern).toEqual(mealPattern);
  });

  it("refuses an empty meal time, water over the cap and an amount without a unit", async () => {
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const m = await t.consentedMember();
    const { programId } = await myProgram(m.token);
    const reject = async (portions: unknown) => {
      const res = await submit(doctor.token, programId, {
        ...content(),
        mealPattern: { portions },
      });
      expect(res.body.code).toBe("VALIDATION_FAILED");
    };

    await reject({ PAGI: {} });
    await reject({ PAGI: { waterLitres: MEAL_WATER_MAX_LITRES + 1 } });
    await reject({ PAGI: { amount: 2 } });
    await reject({ PAGI: { foods: [{ name: "Nasi", amount: 1 }] } });
    await reject({
      PAGI: {
        foods: Array.from({ length: MEAL_FOODS_MAX + 1 }, (_, i) => ({
          name: `Makanan ${i + 1}`,
        })),
      },
    });
  });
});

describe("sesi komunitas", () => {
  const createSession = (
    token: string,
    startsAt: string,
    repeatWeeks = 1,
    educationTopic = "Pola makan seimbang",
  ) =>
    t.call(
      "POST",
      "/v1/community-events",
      {
        startsAt,
        educationTopic,
        exerciseFocus: "Senam kelompok",
        repeatWeeks,
      },
      { token },
    );
  const sessionTypes = async (token: string) =>
    (await inbox(token)).items.filter(
      (n: { type: string }) => n.type === "SESI_KOMUNITAS",
    );
  const moveTo = (eventId: string, startsAt: Date) =>
    t.db
      .update(communityEvents)
      .set({ startsAt })
      .where(eq(communityEvents.id, eventId));
  const record = (token: string, eventId: string, items: unknown[]) =>
    t.call(
      "PUT",
      `/v1/community-events/${eventId}/attendance`,
      { items },
      {
        token,
      },
    );

  it("lets the Health Coach set the weekly schedule and enrols every running member of the Hub", async () => {
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const coach = await hubStaff("HEALTH_COACH", "Coach Andi");
    const otherCoach = await hubStaff("HEALTH_COACH", "Coach Bima");

    expect(
      (await createSession(coach.token, inDays(-1, "09:00"))).body.code,
    ).toBe("VALIDATION_FAILED");
    const series = await createSession(coach.token, inDays(2, "09:00"), 3);
    expect(series.status).toBe(201);
    expect(series.body.items).toHaveLength(3);
    expect(series.body.items[0]).toMatchObject({
      durationMinutes: 120,
      educationMinutes: 60,
      exerciseMinutes: 60,
      location: "Hub Jakarta",
      participantCount: 0,
    });

    const m = await runningMember(doctor, coach);
    const waiting = await approvedMember(doctor);
    const mine = await t.call("GET", "/v1/me/community-events", undefined, {
      token: m.token,
    });
    expect(mine.body.items).toHaveLength(3);
    expect(mine.body.items[0]).toMatchObject({
      participants: [],
      myAttendance: null,
    });
    expect(await sessionTypes(m.token)).toHaveLength(1);

    const sameWeek = await createSession(
      otherCoach.token,
      inDays(2, "15:00"),
      1,
      "Kelola stres",
    );
    expect(sameWeek.body.items[0].participantCount).toBe(0);
    const later = await createSession(
      otherCoach.token,
      inDays(23, "09:00"),
      1,
      "Tidur cukup",
    );
    expect(later.body.items[0].participantCount).toBe(1);
    const afterProgram = await createSession(coach.token, inDays(90, "09:00"));
    expect(afterProgram.body.items[0].participantCount).toBe(0);
    expect(await sessionTypes(m.token)).toHaveLength(2);

    const detail = await t.call(
      "GET",
      `/v1/community-events/${later.body.items[0].eventId}`,
      undefined,
      { token: coach.token },
    );
    expect(detail.body.participants).toEqual([
      expect.objectContaining({
        profileId: m.profileId,
        attendance: null,
        attendanceRecordedAt: null,
      }),
    ]);
    expect(
      detail.body.participants.some(
        (p: { profileId: string }) => p.profileId === waiting.profileId,
      ),
    ).toBe(false);

    const otherHub = await t.staff("HEALTH_COACH", [t.hubB]);
    expect(
      (
        await t.call(
          "GET",
          `/v1/community-events/${later.body.items[0].eventId}`,
          undefined,
          { token: otherHub.token },
        )
      ).status,
    ).toBe(404);
  });

  it("lets any Hub coach take attendance on the day, then only Admin Hub corrects it", async () => {
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const coach = await hubStaff("HEALTH_COACH", "Coach Andi");
    const otherCoach = await hubStaff("HEALTH_COACH", "Coach Bima");
    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const m = await runningMember(doctor, coach);
    const created = await createSession(coach.token, inDays(1, "09:00"));
    const eventId = created.body.items[0].eventId;
    expect(created.body.items[0].attendanceLocksAt).toBe(
      atLocalTime(
        nextLocalDate(localDate(new Date(inDays(1, "09:00")), JAKARTA)),
        "00:00",
        JAKARTA,
      ).toISOString(),
    );

    const early = await record(otherCoach.token, eventId, [
      { profileId: m.profileId, attendance: "HADIR" },
    ]);
    expect(early.body.code).toBe("ATTENDANCE_NOT_OPEN");

    await moveTo(eventId, new Date(Date.now() - 60_000));
    const stranger = await t.consentedMember();
    expect(
      (
        await record(otherCoach.token, eventId, [
          { profileId: stranger.profileId, attendance: "HADIR" },
        ])
      ).body.code,
    ).toBe("VALIDATION_FAILED");
    const marked = await record(otherCoach.token, eventId, [
      { profileId: m.profileId, attendance: "HADIR" },
    ]);
    expect(marked.status).toBe(200);
    expect(marked.body.participants).toEqual([
      expect.objectContaining({
        profileId: m.profileId,
        attendance: "HADIR",
        attendanceRecordedAt: expect.any(String),
      }),
    ]);

    const yesterday = localDate(new Date(Date.now() - 86_400_000), JAKARTA);
    await moveTo(eventId, atLocalTime(yesterday, "09:00", JAKARTA));
    const locked = await record(coach.token, eventId, [
      { profileId: m.profileId, attendance: "TIDAK_HADIR" },
    ]);
    expect(locked.body.code).toBe("ATTENDANCE_LOCKED");
    const corrected = await record(admin.token, eventId, [
      { profileId: m.profileId, attendance: "IZIN" },
    ]);
    expect(corrected.body.participants[0].attendance).toBe("IZIN");
    const mine = await t.call("GET", "/v1/me/community-events", undefined, {
      token: m.token,
    });
    expect(mine.body.items[0].myAttendance).toBe("IZIN");

    const next = await createSession(coach.token, inDays(8, "09:00"));
    const nextId = next.body.items[0].eventId;
    expect(
      (
        await t.call(
          "POST",
          `/v1/community-events/${nextId}/cancel`,
          undefined,
          {
            token: coach.token,
          },
        )
      ).body.status,
    ).toBe("DIBATALKAN");
    await moveTo(nextId, new Date(Date.now() - 60_000));
    expect(
      (
        await record(coach.token, nextId, [
          { profileId: m.profileId, attendance: "HADIR" },
        ])
      ).body.code,
    ).toBe("INVALID_STATUS_TRANSITION");

    const otherHub = await t.staff("HEALTH_COACH", [t.hubB]);
    expect(
      (
        await record(otherHub.token, eventId, [
          { profileId: m.profileId, attendance: "HADIR" },
        ])
      ).status,
    ).toBe(404);
  });
});

describe("sesi komunitas: gambar dan perubahan", () => {
  const IMAGE = { contentType: "image/jpeg" as const, sizeBytes: 300_000 };

  const uploadImage = async (token: string, sizeBytes = IMAGE.sizeBytes) => {
    const target = await t.call(
      "POST",
      "/v1/community-events/images/upload-url",
      { ...IMAGE, sizeBytes },
      { token },
    );
    expect(target.status).toBe(201);
    t.storage.put(target.body.uploadUrl.replace("memory://upload/", ""), {
      sizeBytes,
      contentType: IMAGE.contentType,
    });
    return target.body.imageId as string;
  };

  const createSession = (token: string, startsAt: string, body = {}) =>
    t.call(
      "POST",
      "/v1/community-events",
      {
        startsAt,
        educationTopic: "Pola makan seimbang",
        exerciseFocus: "Senam kelompok",
        repeatWeeks: 1,
        ...body,
      },
      { token },
    );

  const edit = (token: string, eventId: string, body: unknown) =>
    t.call("PATCH", `/v1/community-events/${eventId}`, body, { token });

  const changeNotices = async (token: string) =>
    (await inbox(token)).items.filter(
      (n: { type: string }) => n.type === "SESI_KOMUNITAS_DIUBAH",
    );

  const moveTo = (eventId: string, startsAt: Date) =>
    t.db
      .update(communityEvents)
      .set({ startsAt })
      .where(eq(communityEvents.id, eventId));

  it("shows the image to members and only accepts an image of the same Hub", async () => {
    const admin = await hubStaff("ADMIN_CRM", "Admin Hub");
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const coach = await hubStaff("HEALTH_COACH", "Coach Andi");

    const imageId = await uploadImage(admin.token);
    const session = await createSession(admin.token, inDays(2, "09:00"), {
      imageId,
    });
    expect(session.status).toBe(201);
    expect(session.body.items[0].imageUrl).toContain("memory://download/");
    expect(session.body.items[0].editable).toBe(true);

    const m = await runningMember(doctor, coach);
    const mine = await t.call("GET", "/v1/me/community-events", undefined, {
      token: m.token,
    });
    expect(mine.body.items[0].imageUrl).toContain("memory://download/");

    const neverUploaded = await t.call(
      "POST",
      "/v1/community-events/images/upload-url",
      IMAGE,
      { token: admin.token },
    );
    expect(
      (
        await createSession(admin.token, inDays(3, "09:00"), {
          imageId: neverUploaded.body.imageId,
        })
      ).body.code,
    ).toBe("COMMUNITY_IMAGE_NOT_FOUND");

    const otherHub = await t.staff("ADMIN_CRM", [t.hubB]);
    const otherImage = await uploadImage(otherHub.token);
    expect(
      (
        await createSession(admin.token, inDays(4, "09:00"), {
          imageId: otherImage,
        })
      ).body.code,
    ).toBe("COMMUNITY_IMAGE_NOT_FOUND");
  });

  it("notifies every enrolled member on a real change and stays silent otherwise", async () => {
    const admin = await hubStaff("ADMIN_CRM", "Admin Hub");
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const coach = await hubStaff("HEALTH_COACH", "Coach Andi");
    const session = await createSession(admin.token, inDays(2, "09:00"));
    const eventId = session.body.items[0].eventId as string;
    const m = await runningMember(doctor, coach);
    expect(
      (
        await t.call("GET", `/v1/community-events/${eventId}`, undefined, {
          token: admin.token,
        })
      ).body.participantCount,
    ).toBe(1);
    expect(await changeNotices(m.token)).toHaveLength(0);

    const imageId = await uploadImage(admin.token);
    const changed = await edit(admin.token, eventId, {
      educationTopic: "Tidur berkualitas",
      notes: "Bawa matras",
      imageId,
    });
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({
      educationTopic: "Tidur berkualitas",
      notes: "Bawa matras",
      exerciseFocus: "Senam kelompok",
    });
    expect(changed.body.imageUrl).toContain("memory://download/");
    expect(await changeNotices(m.token)).toHaveLength(1);

    const same = await edit(admin.token, eventId, {
      educationTopic: "Tidur berkualitas",
    });
    expect(same.status).toBe(200);
    expect(await changeNotices(m.token)).toHaveLength(1);

    const cleared = await edit(admin.token, eventId, {
      notes: null,
      imageId: null,
    });
    expect(cleared.body.notes).toBeNull();
    expect(cleared.body.imageUrl).toBeNull();
    expect(await changeNotices(m.token)).toHaveLength(2);
  });

  it("sends one change notice addressed to every enrolled member, without the typed location", async () => {
    const admin = await hubStaff("ADMIN_CRM", "Admin Hub");
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const coach = await hubStaff("HEALTH_COACH", "Coach Andi");
    const session = await createSession(admin.token, inDays(2, "09:00"));
    const eventId = session.body.items[0].eventId as string;
    const a = await runningMember(doctor, coach);
    const b = await runningMember(doctor, coach);

    await edit(admin.token, eventId, {
      educationTopic: "Tidur berkualitas",
      location: "Ruang Klinik Diabetes lantai 2",
    });

    const [notice] = await changeNotices(a.token);
    expect(notice?.body).not.toContain("Diabetes");
    expect(notice?.userIds.toSorted()).toEqual([a.userId, b.userId].toSorted());
    expect(await changeNotices(b.token)).toEqual([notice]);
  });

  it("keeps the new time inside the same Hub week and refuses a session that started or was cancelled", async () => {
    const admin = await hubStaff("ADMIN_CRM", "Admin Hub");
    const session = await createSession(admin.token, inDays(2, "09:00"));
    const eventId = session.body.items[0].eventId as string;
    const week = hubWeek(new Date(session.body.items[0].startsAt), JAKARTA);

    const outside = await edit(admin.token, eventId, {
      startsAt: new Date(week.end.getTime() + 3_600_000).toISOString(),
    });
    expect(outside.body.code).toBe("VALIDATION_FAILED");
    expect(
      (await edit(admin.token, eventId, { startsAt: inDays(-1, "09:00") })).body
        .code,
    ).toBe("VALIDATION_FAILED");

    const inside = new Date(
      Math.min(week.end.getTime() - 3_600_000, Date.now() + 3 * 86_400_000),
    );
    const moved = await edit(admin.token, eventId, {
      startsAt: inside.toISOString(),
    });
    expect(moved.status).toBe(200);
    expect(moved.body.startsAt).toBe(inside.toISOString());

    const otherHub = await t.staff("ADMIN_CRM", [t.hubB]);
    expect(
      (await edit(otherHub.token, eventId, { educationTopic: "Lain" })).status,
    ).toBe(404);

    await t.call(`POST`, `/v1/community-events/${eventId}/cancel`, undefined, {
      token: admin.token,
    });
    expect(
      (await edit(admin.token, eventId, { educationTopic: "Lain" })).body.code,
    ).toBe("COMMUNITY_EVENT_LOCKED");

    const started = await createSession(admin.token, inDays(2, "09:00"));
    const startedId = started.body.items[0].eventId as string;
    await moveTo(startedId, new Date(Date.now() - 60_000));
    expect(
      (await edit(admin.token, startedId, { educationTopic: "Lain" })).body
        .code,
    ).toBe("COMMUNITY_EVENT_LOCKED");
  });
});

describe("sesi coaching", () => {
  it("books one 15-minute session per program week with the chosen coach", async () => {
    const doctor = await hubStaff("DOKTER", "dr. Rina");
    const coach = await hubStaff("HEALTH_COACH", "Coach Andi");
    const m = await runningMember(doctor, coach);

    const options = await t.call("GET", "/v1/me/coaching/options", undefined, {
      token: m.token,
    });
    expect(options.body).toMatchObject({
      coach: { userId: coach.userId, name: "Coach Andi" },
      durationMinutes: 15,
      startDate: m.startDate,
    });
    expect(options.body.weeks).toHaveLength(12);
    const [day] = options.body.days;
    expect(day.date > m.startDate).toBe(true);
    expect(day.times[0]).toBe("08:00");
    expect(day.times.at(-1)).toBe("16:45");

    const book = (time: string, date = day.date, token = m.token) =>
      t.call("PUT", "/v1/me/coaching/session", { date, time }, { token });
    const offHours = await book("17:00");
    expect(offHours.body.code).toBe("VALIDATION_FAILED");
    const booked = await book("09:00");
    expect(booked.body).toMatchObject({
      type: "SESI_COACHING",
      status: "TERJADWAL",
      durationMinutes: 15,
      officer: { userId: coach.userId },
      notes: `Minggu ${day.week}`,
    });
    const moved = await book("10:15");
    expect(moved.body.scheduleId).toBe(booked.body.scheduleId);
    expect(moved.body.startsAt).toBe(
      atLocalTime(day.date, "10:15", JAKARTA).toISOString(),
    );

    const other = await runningMember(doctor, coach);
    const clash = await book("10:15", day.date, other.token);
    expect(clash.body.code).toBe("SLOT_UNAVAILABLE");
    expect((await book("10:30", day.date, other.token)).status).toBe(200);

    await t.db.execute(
      sql`update jadwal_member set status = 'SELESAI' where id = ${booked.body.scheduleId}`,
    );
    const sameWeek = (
      await t.call("GET", "/v1/me/coaching/options", undefined, {
        token: m.token,
      })
    ).body;
    expect(
      sameWeek.days.some((d: { week: number }) => d.week === day.week),
    ).toBe(false);
    expect((await book("11:00")).body.code).toBe("COACHING_WEEK_TAKEN");

    const staffMade = await t.call(
      "POST",
      "/v1/schedules",
      {
        profileId: m.profileId,
        type: "SESI_COACHING",
        startsAt: atLocalTime(
          nextLocalDate(day.date),
          "09:00",
          JAKARTA,
        ).toISOString(),
        location: "Hub Jakarta",
      },
      { token: coach.token },
    );
    expect(staffMade.body.code).toBe("VALIDATION_FAILED");
  });
});
