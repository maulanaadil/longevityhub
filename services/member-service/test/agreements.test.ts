import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { AGREEMENT_DOCUMENTS, AgreementType } from "@repo/contracts";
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

const acceptAll = (overrides: Partial<Record<AgreementType, object>> = {}) => ({
  decisions: AgreementType.options.map((type) => ({
    type,
    version: AGREEMENT_DOCUMENTS[type].version,
    accepted: true,
    items: AGREEMENT_DOCUMENTS[type].items.map((i) => i.code),
    ...overrides[type],
  })),
  notes: "Bagaimana jika saya berhalangan coaching?",
});

const screenedMember = async (healthStatus: "KUNING" | "MERAH" | null) => {
  const m = await t.member();
  const reg = await t.registerReady(m.token);
  const admin = await t.staff("ADMIN_CRM", [t.hubA]);
  const verified = await t.call(
    "POST",
    `/v1/registrations/${reg.body.profileId}/verify`,
    t.verifyReview(),
    { token: admin.token },
  );
  await t.call(
    "PUT",
    "/v1/me/screening/health-info",
    {
      complaintsGoals: "Ingin lebih bugar",
      medicalHistory: "Tidak ada",
      medicationsAllergies: "Tidak ada",
      activityLimitations: "Tidak ada",
      redFlags: [],
    },
    { token: m.token },
  );
  if (healthStatus) {
    const doctor = await t.staff("DOKTER", [t.hubA]);
    await t.call(
      "POST",
      `/v1/screenings/${verified.body.screening.screeningId}/decision`,
      {
        anamnesis: {
          complaintsGoals: "Ingin lebih bugar",
          relevantHistory: "",
          medicationsAllergies: "",
        },
        examination: "TD 130/85",
        clinicalAssessment: "Perlu pemantauan",
        healthStatus,
        directive:
          healthStatus === "KUNING" ? "LANJUT_DENGAN_MONITORING" : "RUJUK",
        directiveNotes: "Pantau tekanan darah",
      },
      { token: doctor.token },
    );
  }
  return { ...m, profileId: reg.body.profileId as string };
};

const submit = (token: string, body: unknown) =>
  t.call("POST", "/v1/me/agreements", body, { token });

describe("hak & kewajiban and consents (SOP Registrasi langkah 7–8)", () => {
  it("records every decision once the member is eligible", async () => {
    const m = await screenedMember("KUNING");
    const res = await submit(
      m.token,
      acceptAll({ KANAL_KOMUNITAS: { accepted: false, items: [] } }),
    );
    expect(res.status).toBe(201);
    expect(res.body.agreementsComplete).toBe(true);
    const byType = Object.fromEntries(
      res.body.agreements.map((a: { type: string }) => [a.type, a]),
    );
    expect(byType.HAK_KEWAJIBAN).toMatchObject({
      accepted: true,
      items: ["HK1", "HK2", "HK3", "HK4", "HK5", "HK6", "HK7", "HK8", "HK9"],
      notes: "Bagaimana jika saya berhalangan coaching?",
    });
    expect(byType.KANAL_KOMUNITAS).toMatchObject({
      accepted: false,
      items: [],
    });

    const admin = await t.staff("ADMIN_CRM", [t.hubA]);
    const staffView = await t.call(
      "GET",
      `/v1/registrations/${m.profileId}`,
      undefined,
      {
        token: admin.token,
      },
    );
    expect(staffView.body.agreementsComplete).toBe(true);
  });

  it("keeps history: a new submission appends, the latest decision counts", async () => {
    const m = await screenedMember("KUNING");
    await submit(
      m.token,
      acceptAll({ KANAL_KOMUNITAS: { accepted: false, items: [] } }),
    );
    const again = await submit(m.token, acceptAll());
    const community = again.body.agreements.find(
      (a: { type: string }) => a.type === "KANAL_KOMUNITAS",
    );
    expect(community.accepted).toBe(true);
    const count = await t.db.execute(
      sql`select count(*)::int as n from persetujuan_member`,
    );
    expect((count.rows[0] as { n: number }).n).toBe(8);
    await expect(
      t.db.execute(sql`update persetujuan_member set disetujui = false`),
    ).rejects.toThrow();
    await expect(
      t.db.execute(sql`delete from persetujuan_member`),
    ).rejects.toThrow();
  });

  it("is closed until the doctor rules Layak or Layak bersyarat", async () => {
    const pending = await screenedMember(null);
    expect((await submit(pending.token, acceptAll())).body.code).toBe(
      "NOT_ELIGIBLE",
    );
    const referred = await screenedMember("MERAH");
    expect((await submit(referred.token, acceptAll())).body.code).toBe(
      "NOT_ELIGIBLE",
    );
  });

  it("requires every statement of required documents on the current version", async () => {
    const m = await screenedMember("KUNING");
    const missingItem = await submit(
      m.token,
      acceptAll({ HAK_KEWAJIBAN: { items: ["HK1", "HK2"] } }),
    );
    expect(missingItem.status).toBe(422);
    expect(missingItem.body.code).toBe("AGREEMENT_INCOMPLETE");
    const declinedRequired = await submit(
      m.token,
      acceptAll({ PRIVASI_DATA: { accepted: false, items: [] } }),
    );
    expect(declinedRequired.body.code).toBe("AGREEMENT_INCOMPLETE");
    const outdated = await submit(
      m.token,
      acceptAll({ HAK_KEWAJIBAN: { version: "LAMA" } }),
    );
    expect(outdated.body.code).toBe("AGREEMENT_OUTDATED");
    const duplicate = await submit(m.token, {
      decisions: [
        ...acceptAll().decisions.slice(0, 3),
        acceptAll().decisions[0],
      ],
    });
    expect(duplicate.status).toBe(400);
  });
});
