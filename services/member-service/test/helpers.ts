import { randomBytes, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { inject } from "vitest";
import { memoryTransport } from "@repo/events";
import {
  createDb,
  createFieldCipher,
  createJwtVerifier,
  createLogger,
  createLookupHasher,
} from "@repo/service-kit";
import {
  createTestKeys,
  jsonRequest,
  TEST_AUDIENCE,
  TEST_ISSUER,
} from "@repo/service-kit/testing";
import { memoryDriver } from "@repo/storage";
import type { Role } from "@repo/contracts";
import { buildApp } from "../src/app";
import { hubRefs } from "../src/db/schema";

const randomBirthDate = () => {
  const y = 1950 + Math.floor(Math.random() * 50);
  const m = String(1 + Math.floor(Math.random() * 12)).padStart(2, "0");
  const d = String(1 + Math.floor(Math.random() * 28)).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export const setupMember = async () => {
  const { db, close } = createDb(inject("databaseUrl"), { max: 5 });
  const keys = await createTestKeys();
  const storage = memoryDriver();
  const events = memoryTransport();
  const deps = {
    db,
    logger: createLogger({ service: "member-test", level: "silent" }),
    cipher: createFieldCipher(randomBytes(32).toString("base64")),
    hmac: createLookupHasher(randomBytes(32).toString("base64")),
    storage: storage.driver,
    calendar: { holidays: new Set<string>(), closingHour: 17 },
    reviewSlaDays: 2,
    identity: null,
    transport: events.transport,
    verifier: createJwtVerifier({
      issuer: TEST_ISSUER,
      audience: TEST_AUDIENCE,
      jwks: keys.jwks,
    }),
    internalAuth: { mode: "dev" as const, allowedCallers: [] },
    docs: false,
    draftArchiveDays: 30,
  };
  const { app, publisher } = buildApp(deps);

  const hubA = randomUUID();
  const hubB = randomUUID();

  const reset = async () => {
    await db.execute(sql`truncate table permintaan_koreksi, kandidat_duplikat, kekurangan_registrasi, dokumen_member,
      persetujuan, preferensi_komunikasi, asal_komunitas, kontak_darurat, log_kontak, review_registrasi,
      urutan_nomor_member, profil_member, hub_ref, outbox, processed_events, idempotency_keys, log_audit
      restart identity cascade`);
    // keep only the DRAF v1 consent texts seeded by migration
    await db.execute(sql`delete from teks_persetujuan where versi_teks > 1`);
    await db.execute(sql`update teks_persetujuan set berlaku_sampai = null`);
    await db.insert(hubRefs).values([
      {
        hubId: hubA,
        code: "JKT01",
        name: "Hub Jakarta",
        timezone: "Asia/Jakarta",
        status: "AKTIF",
      },
      {
        hubId: hubB,
        code: "DPS01",
        name: "Hub Denpasar",
        timezone: "Asia/Makassar",
        status: "AKTIF",
      },
    ]);
    events.published.length = 0;
  };

  const call = async (
    method: string,
    path: string,
    body?: unknown,
    opts: Parameters<typeof jsonRequest>[2] = {},
  ) => {
    const res = await app.request(path, jsonRequest(method, body, opts));
    const text = await res.text();
    return {
      status: res.status,
      headers: res.headers,
      body: text ? JSON.parse(text) : undefined,
    };
  };

  const member = async () => {
    const userId = randomUUID();
    const token = await keys.sign({
      sub: userId,
      roles: ["MEMBER"],
      mfa: false,
    });
    return { userId, token };
  };
  const staff = async (role: Role, hubIds: string[]) => {
    const userId = randomUUID();
    const token = await keys.sign({
      sub: userId,
      roles: [role],
      hubIds,
      mfa: true,
    });
    return { userId, token };
  };

  /** Completes every member-side requirement. */
  const fillRegistration = async (
    token: string,
    o: {
      hubId?: string;
      fullName?: string;
      birthDate?: string;
      identityNumber?: string;
      phone?: string;
      declineFoto?: boolean;
    } = {},
  ) => {
    const put = (section: string, body: unknown) =>
      call("PUT", `/v1/me/registration/sections/${section}`, body, { token });
    const must = async (p: Promise<{ status: number; body: unknown }>) => {
      const r = await p;
      if (r.status >= 300)
        throw new Error(`step failed ${r.status}: ${JSON.stringify(r.body)}`);
      return r;
    };
    await must(call("POST", "/v1/me/registration", undefined, { token }));
    await must(put("hub", { hubId: o.hubId ?? hubA }));
    await must(
      put("identity", {
        fullName: o.fullName ?? "Siti Rahmawati",
        birthDate: o.birthDate ?? randomBirthDate(),
        sex: "PEREMPUAN",
        identityType: "KTP",
        identityNumber:
          o.identityNumber ??
          `3171${Math.floor(Math.random() * 1e12)
            .toString()
            .padStart(12, "0")}`,
      }),
    );
    await must(
      put("contact", {
        phone:
          o.phone ??
          `0812${Math.floor(Math.random() * 1e8)
            .toString()
            .padStart(8, "0")}`,
      }),
    );
    await must(
      put("address", {
        address: "Jl. Kenanga No. 10",
        city: "Jakarta Selatan",
        province: "DKI Jakarta",
      }),
    );
    await must(put("interest", { referralSource: "KOMUNITAS" }));
    await must(
      call(
        "POST",
        "/v1/me/registration/emergency-contacts",
        {
          name: "Budi Santoso",
          relationship: "Suami",
          phone: `0813${Math.floor(Math.random() * 1e8)
            .toString()
            .padStart(8, "0")}`,
        },
        { token },
      ),
    );
    const up = await must(
      call(
        "POST",
        "/v1/me/registration/documents/upload-url",
        {
          type: "IDENTITAS",
          fileName: "ktp.jpg",
          contentType: "image/jpeg",
          sizeBytes: 120_000,
        },
        { token },
      ),
    );
    const { documentId, uploadUrl } = up.body as {
      documentId: string;
      uploadUrl: string;
    };
    storage.put(uploadUrl.replace("memory://upload/", ""), {
      sizeBytes: 120_000,
      contentType: "image/jpeg",
    });
    await must(
      call(
        "POST",
        `/v1/me/registration/documents/${documentId}/confirm`,
        undefined,
        { token },
      ),
    );
    const texts = (await call("GET", "/v1/consent-texts", undefined, { token }))
      .body.items as {
      id: string;
      type: string;
      mandatory: boolean;
    }[];
    await must(
      call(
        "POST",
        "/v1/me/registration/consents",
        {
          decisions: texts.map((t) => ({
            consentTextId: t.id,
            decision:
              t.type === "FOTO" && o.declineFoto ? "TIDAK_SETUJU" : "SETUJU",
          })),
        },
        { token },
      ),
    );
    return (await call("GET", "/v1/me/registration", undefined, { token }))
      .body;
  };

  /** Admin-side checks for a submitted registration. */
  const completeReview = async (adminToken: string, profileId: string) => {
    await call("POST", `/v1/registrations/${profileId}/claim`, undefined, {
      token: adminToken,
    });
    await call(
      "POST",
      `/v1/registrations/${profileId}/contact-logs`,
      {
        channel: "WHATSAPP",
        outcome: "Nomor aktif, dikonfirmasi",
        contactVerified: true,
      },
      { token: adminToken },
    );
    await call(
      "POST",
      `/v1/registrations/${profileId}/identity-check`,
      { checked: true },
      { token: adminToken },
    );
    await call(
      "POST",
      `/v1/registrations/${profileId}/teach-back`,
      { understood: true },
      { token: adminToken },
    );
  };

  return {
    app,
    db,
    close,
    reset,
    call,
    member,
    staff,
    fillRegistration,
    completeReview,
    events,
    publisher,
    storage,
    hubA,
    hubB,
    deps,
  };
};
