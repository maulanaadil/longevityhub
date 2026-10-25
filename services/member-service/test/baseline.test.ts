import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { BaselineDomain } from "@repo/contracts";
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

const measured = {
  status: "TERSEDIA",
  finding: "Tidur 5 jam, sering terbangun",
  measuredOn: "2026-10-20",
  source: "Wawancara asesmen",
};

const withCoach = async () => {
  const coach = await t.staff("HEALTH_COACH", [t.hubA]);
  const m = await t.activeMember({
    coach: { userId: coach.userId, name: "Coach Rina" },
  });
  const record = (token: string, domain: string, body: object) =>
    t.call("PUT", `/v1/members/${m.profileId}/baseline/${domain}`, body, {
      token,
    });
  const validate = (token: string, domain: string) =>
    t.call(
      "POST",
      `/v1/members/${m.profileId}/baseline/${domain}/validate`,
      undefined,
      { token },
    );
  return { coach, m, record, validate };
};

describe("Paspor baseline (M1-R02)", () => {
  it("versions every change and lets only the member's Health Coach validate", async () => {
    const { coach, m, record, validate } = await withCoach();
    const doctor = await t.staff("DOKTER", [t.hubA]);
    const otherCoach = await t.staff("HEALTH_COACH", [t.hubA]);

    const empty = await t.call(
      "GET",
      `/v1/members/${m.profileId}/baseline`,
      undefined,
      { token: coach.token },
    );
    expect(empty.body.domains).toHaveLength(8);
    expect(empty.body.coach.name).toBe("Coach Rina");
    expect(empty.body.complete).toBe(false);

    const first = await record(coach.token, "TIDUR", measured);
    expect(first.status).toBe(200);
    expect(
      (await validate(coach.token, "TIDUR")).body.domains.find(
        (d: { domain: string }) => d.domain === "TIDUR",
      ).current.validatedBy.name,
    ).toBe("Coach Rina");

    expect((await record(doctor.token, "TIDUR", measured)).body.code).toBe(
      "BASELINE_CHANGE_REASON_REQUIRED",
    );
    const changed = await record(doctor.token, "TIDUR", {
      ...measured,
      finding: "Tidur 6 jam",
      changeReason: "Hasil wawancara ulang",
    });
    const tidur = changed.body.domains.find(
      (d: { domain: string }) => d.domain === "TIDUR",
    ).current;
    expect(tidur).toMatchObject({
      version: 2,
      finding: "Tidur 6 jam",
      validatedAt: null,
    });
    const versions = await t.db.execute(
      sql`select versi from baseline_paspor where domain = 'TIDUR' order by versi`,
    );
    expect(versions.rows.map((r) => r.versi)).toEqual([1, 2]);

    expect(
      (await record(doctor.token, "POLA_MAKAN", { status: "BELUM_DIUKUR" }))
        .status,
    ).toBe(400);
    expect(
      (
        await record(doctor.token, "POLA_MAKAN", {
          status: "BELUM_DIUKUR",
          reason: "Food recall belum dilakukan",
        })
      ).status,
    ).toBe(200);

    expect((await validate(doctor.token, "TIDUR")).body.code).toBe("FORBIDDEN");
    expect((await validate(otherCoach.token, "TIDUR")).body.code).toBe(
      "FORBIDDEN",
    );
    expect((await validate(coach.token, "STATUS_PSIKOLOGIS")).body.code).toBe(
      "BASELINE_NOT_RECORDED",
    );
  });

  it("is complete once every domain is validated, and stays inside the hub", async () => {
    const { coach, m, record, validate } = await withCoach();
    for (const domain of BaselineDomain.options) {
      await record(coach.token, domain, measured);
      await validate(coach.token, domain);
    }
    const mine = await t.call("GET", "/v1/me/baseline", undefined, {
      token: m.token,
    });
    expect(mine.body.complete).toBe(true);

    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const elsewhere = await t.staff("HEALTH_COACH", [t.hubB]);
    expect(
      (
        await t.call("GET", `/v1/members/${m.profileId}/baseline`, undefined, {
          token: admin.token,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await t.call("GET", `/v1/members/${m.profileId}/baseline`, undefined, {
          token: elsewhere.token,
        })
      ).body.code,
    ).toBe("PASSPORT_NOT_FOUND");
  });

  it("rejects a measurement date in the future", async () => {
    const { coach, record } = await withCoach();
    const res = await record(coach.token, "INDEKS_TUBUH", {
      ...measured,
      measuredOn: "2999-01-01",
    });
    expect(res.body.code).toBe("VALIDATION_FAILED");
  });
});
