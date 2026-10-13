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

const program = {
  code: "PROG-12M",
  name: "Program Sehat Metabolisme 12 Minggu",
  description: "Program intensif dengan coaching mingguan",
  duration: "12 minggu",
  schedule: "Coaching tiap minggu; evaluasi minggu 4, 8, 12",
  benefits: ["Assessment 8 domain", "Paspor Sehat"],
  included: ["Coaching mingguan"],
  excluded: ["Pemeriksaan laboratorium"],
  prices: [
    { period: "TAHUNAN", price: 12_000_000, discountPercent: 15 },
    { period: "BULANAN", price: 1_000_000 },
  ],
};

describe("package catalogue (SOP Registrasi langkah 6)", () => {
  it("lets SUPER_ADMIN_IT create, edit and delete; members see active packages only", async () => {
    const admin = await t.staff("SUPER_ADMIN_IT", []);
    const created = await t.call("POST", "/v1/packages", program, {
      token: admin.token,
    });
    expect(created.status).toBe(201);
    expect(created.body.prices).toEqual([
      {
        period: "BULANAN",
        price: 1_000_000,
        discountPercent: 0,
        finalPrice: 1_000_000,
      },
      {
        period: "TAHUNAN",
        price: 12_000_000,
        discountPercent: 15,
        finalPrice: 10_200_000,
      },
    ]);
    const id = created.body.packageId as string;

    expect(
      (await t.call("POST", "/v1/packages", program, { token: admin.token }))
        .body.code,
    ).toBe("PACKAGE_CODE_TAKEN");

    const member = await t.member();
    const list = await t.call("GET", "/v1/packages", undefined, {
      token: member.token,
    });
    expect(list.body.items.map((p: { code: string }) => p.code)).toEqual([
      "PROG-12M",
    ]);

    const updated = await t.call(
      "PUT",
      `/v1/packages/${id}`,
      {
        ...program,
        active: false,
        prices: [{ period: "BULANAN", price: 1_100_000 }],
      },
      { token: admin.token },
    );
    expect(updated.body).toMatchObject({
      active: false,
      prices: [{ period: "BULANAN", price: 1_100_000 }],
    });

    expect(
      (await t.call("GET", "/v1/packages", undefined, { token: member.token }))
        .body.items,
    ).toEqual([]);
    expect(
      (
        await t.call("GET", `/v1/packages/${id}`, undefined, {
          token: member.token,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await t.call("GET", "/v1/packages?includeInactive=true", undefined, {
          token: member.token,
        })
      ).body.items,
    ).toEqual([]);
    expect(
      (
        await t.call("GET", "/v1/packages?includeInactive=true", undefined, {
          token: admin.token,
        })
      ).body.items,
    ).toHaveLength(1);

    expect(
      (
        await t.call("DELETE", `/v1/packages/${id}`, undefined, {
          token: admin.token,
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await t.call("GET", `/v1/packages/${id}`, undefined, {
          token: admin.token,
        })
      ).status,
    ).toBe(404);
  });

  it("is managed by SUPER_ADMIN_IT only", async () => {
    for (const role of ["ADMIN_CRM", "HUB_LEAD", "DOKTER"] as const) {
      const staff = await t.staff(role, [t.hubA]);
      expect(
        (await t.call("POST", "/v1/packages", program, { token: staff.token }))
          .status,
      ).toBe(403);
    }
    const member = await t.member();
    expect(
      (await t.call("POST", "/v1/packages", program, { token: member.token }))
        .status,
    ).toBe(403);
  });

  it("validates prices: at least one, one per period, discount 0–100", async () => {
    const admin = await t.staff("SUPER_ADMIN_IT", []);
    for (const prices of [
      [],
      [
        { period: "BULANAN", price: 1 },
        { period: "BULANAN", price: 2 },
      ],
      [{ period: "TAHUNAN", price: 1, discountPercent: 120 }],
    ]) {
      expect(
        (
          await t.call(
            "POST",
            "/v1/packages",
            { ...program, prices },
            { token: admin.token },
          )
        ).status,
      ).toBe(400);
    }
  });
});
